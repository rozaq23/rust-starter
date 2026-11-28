use axum_test::multipart::{MultipartForm, Part};
use loco_rs::testing::prelude::*;
use serde_json::json;
use serial_test::serial;
use starter::{app::App, dtos::common::Page, views::media::MediaResponse};

use super::prepare_data::{self, auth_header};

fn form(name: &str, bytes: Vec<u8>) -> MultipartForm {
    MultipartForm::new().add_part("file", Part::bytes(bytes).file_name(name.to_string()))
}

#[tokio::test]
#[serial]
async fn an_admin_uploads_lists_serves_and_deletes_media() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let auth = || auth_header(&admin.token);

        let (k, v) = auth();
        let res = request
            .post("/api/internal/media")
            .add_header(k, v)
            .multipart(form("Logo Toko.PNG", b"\x89PNG fake".to_vec()))
            .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        let media: MediaResponse = serde_json::from_str(&res.text()).unwrap();
        assert_eq!(media.content_type, "image/png");
        assert!(media.is_image);
        assert_eq!(media.driver, "local");

        let (k, v) = auth();
        let res = request
            .get("/api/internal/media?search=logo")
            .add_header(k, v)
            .await;
        let page: Page<MediaResponse> = serde_json::from_str(&res.text()).unwrap();
        assert_eq!(page.total_items, 1);

        // Public link: no token needed; images open inline, downloads are attachments.
        let res = request.get(&media.url).await;
        assert_eq!(res.status_code(), 200);
        assert_eq!(res.as_bytes().as_ref(), b"\x89PNG fake");
        assert_eq!(res.header("content-type"), "image/png");
        assert!(res
            .header("content-disposition")
            .to_str()
            .unwrap()
            .starts_with("inline"));
        let res = request.get(&format!("{}?download=1", media.url)).await;
        assert!(res
            .header("content-disposition")
            .to_str()
            .unwrap()
            .starts_with("attachment"));

        let (k, v) = auth();
        let res = request
            .delete(&format!("/api/internal/media/{}", media.id))
            .add_header(k, v)
            .await;
        assert_eq!(res.status_code(), 200);
        assert_eq!(request.get(&media.url).await.status_code(), 404);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn uploads_are_limited_by_type_size_and_permission() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let upload = |token: &str, name: &str, bytes: Vec<u8>| {
            let (k, v) = auth_header(token);
            request
                .post("/api/internal/media")
                .add_header(k, v)
                .multipart(form(name, bytes))
        };

        let res = upload(&admin.token, "x.svg", b"<svg onload=alert(1)>".to_vec()).await;
        assert_eq!(res.status_code(), 400, "SVG can carry scripts");

        let (k, v) = auth_header(&admin.token);
        request
            .put("/api/internal/settings")
            .add_header(k, v)
            .json(&json!({ "values": { "storage.max_upload_mb": 1 } }))
            .await;
        let res = upload(&admin.token, "big.pdf", vec![0; 1024 * 1024 + 1]).await;
        assert_eq!(res.status_code(), 400);
        assert!(res.text().contains("1 MB"), "{}", res.text());

        let employee = prepare_data::init_employee(&request, &ctx).await;
        let res = upload(&employee.token, "a.png", b"png".to_vec()).await;
        assert_eq!(res.status_code(), 403);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn incomplete_s3_settings_are_reported_by_the_storage_test() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let (k, v) = auth_header(&admin.token);
        let res = request
            .post("/api/internal/settings/storage/test")
            .add_header(k, v)
            .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());

        let (k, v) = auth_header(&admin.token);
        request
            .put("/api/internal/settings")
            .add_header(k, v)
            .json(&json!({ "values": { "storage.driver": "s3" } }))
            .await;
        let (k, v) = auth_header(&admin.token);
        let res = request
            .post("/api/internal/settings/storage/test")
            .add_header(k, v)
            .await;
        assert_eq!(res.status_code(), 400);
        assert!(res.text().contains("belum lengkap"), "{}", res.text());
    })
    .await;
}

#[tokio::test]
#[serial]
async fn the_logo_and_colour_reach_the_public_settings() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let upload = |name: &str| {
            let (k, v) = auth_header(&admin.token);
            request
                .post("/api/internal/media")
                .add_header(k, v)
                .multipart(form(name, b"data".to_vec()))
        };
        let put = |values: serde_json::Value| {
            let (k, v) = auth_header(&admin.token);
            request
                .put("/api/internal/settings")
                .add_header(k, v)
                .json(&json!({ "values": values }))
        };
        let logo: MediaResponse = serde_json::from_str(&upload("logo.png").await.text()).unwrap();
        let pdf: MediaResponse = serde_json::from_str(&upload("doc.pdf").await.text()).unwrap();

        assert_eq!(
            put(json!({ "general.logo": pdf.id })).await.status_code(),
            400
        );
        assert_eq!(
            put(json!({ "display.primary_color": "red" }))
                .await
                .status_code(),
            400
        );
        let res = put(json!({ "general.logo": logo.id, "display.primary_color": "#0f766e" })).await;
        assert_eq!(res.status_code(), 200, "{}", res.text());

        let public: serde_json::Value =
            serde_json::from_str(&request.get("/api/internal/settings/public").await.text())
                .unwrap();
        assert_eq!(public["logoUrl"], json!(logo.url));
        assert_eq!(public["faviconUrl"], json!(null));
        assert_eq!(public["primaryColor"], json!("#0f766e"));
    })
    .await;
}
