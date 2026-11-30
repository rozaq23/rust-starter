use axum_test::multipart::{MultipartForm, Part};
use loco_rs::testing::prelude::*;
use sea_orm::{ActiveModelTrait, ActiveValue};
use serde_json::json;
use serial_test::serial;
use starter::{
    app::App,
    dtos::common::Page,
    models::{app_settings, medias},
    views::{
        app_settings::StorageUsage,
        media::{MediaPath, MediaResponse, MediaTree},
    },
};

use super::prepare_data::{self, auth_header};

/// A real 1000×10 PNG: image uploads are decoded, so made-up bytes are refused.
fn png() -> Vec<u8> {
    let img = image::RgbImage::from_pixel(1000, 10, image::Rgb([10, 120, 200]));
    let mut out = std::io::Cursor::new(Vec::new());
    img.write_to(&mut out, image::ImageFormat::Png).unwrap();
    out.into_inner()
}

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
            .multipart(form("Logo Toko.PNG", png()))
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

        // Public link: no token needed; images open inline as WebP (a smaller version for
        // `?w=`), downloads are the original file as attachments.
        let res = request.get(&media.url).await;
        assert_eq!(res.status_code(), 200);
        assert_eq!(res.header("content-type"), "image/webp");
        assert_eq!(
            image::load_from_memory(res.as_bytes()).unwrap().width(),
            1000
        );
        let res = request.get(&format!("{}?w=300", media.url)).await;
        assert_eq!(
            image::load_from_memory(res.as_bytes()).unwrap().width(),
            320
        );
        assert!(res
            .header("content-disposition")
            .to_str()
            .unwrap()
            .starts_with("inline"));
        let res = request.get(&format!("{}?download=1", media.url)).await;
        assert_eq!(res.header("content-type"), "image/png");
        assert_eq!(res.as_bytes().as_ref(), png().as_slice());
        assert!(res
            .header("content-disposition")
            .to_str()
            .unwrap()
            .starts_with("attachment"));
        // A download is not framed by anyone.
        assert!(res
            .maybe_header("x-frame-options")
            .is_none_or(|v| v != "SAMEORIGIN"));

        let (k, v) = auth();
        let res = request
            .post("/api/internal/media/delete")
            .add_header(k, v)
            .json(&json!({ "paths": [media.path] }))
            .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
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
        let res = upload(&admin.token, "broken.png", b"not a png".to_vec()).await;
        assert_eq!(
            res.status_code(),
            400,
            "an image that cannot be decoded is refused"
        );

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
                .multipart(form(name, png()))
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

#[tokio::test]
#[serial]
async fn folders_rename_move_copy_and_delete() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let post = |url: &'static str, body: serde_json::Value| {
            let (k, v) = auth_header(&admin.token);
            request.post(url).add_header(k, v).json(&body)
        };
        let path = |res: axum_test::TestResponse| {
            assert_eq!(res.status_code(), 200, "{}", res.text());
            serde_json::from_str::<MediaPath>(&res.text()).unwrap().path
        };
        let upload = |folder: &str, name: &str| {
            let (k, v) = auth_header(&admin.token);
            request
                .post("/api/internal/media")
                .add_header(k, v)
                .multipart(
                    MultipartForm::new()
                        .add_text("folder", folder.to_string())
                        .add_part("file", Part::bytes(png()).file_name(name.to_string())),
                )
        };
        let tree = || async {
            let (k, v) = auth_header(&admin.token);
            let res = request
                .get("/api/internal/media/tree")
                .add_header(k, v)
                .await;
            let tree: MediaTree = serde_json::from_str(&res.text()).unwrap();
            let mut paths: Vec<String> = tree.folders.into_iter().map(|f| f.path).collect();
            paths.extend(tree.files.into_iter().map(|f| f.path));
            paths.sort();
            paths
        };

        let docs = path(
            post(
                "/api/internal/media/folders",
                json!({ "parent": "/", "name": "Docs" }),
            )
            .await,
        );
        assert_eq!(docs, "/Docs");
        let again = path(
            post(
                "/api/internal/media/folders",
                json!({ "parent": "/", "name": "Docs" }),
            )
            .await,
        );
        assert_eq!(again, "/Docs (1)", "a taken name gets a number");

        let file: MediaResponse =
            serde_json::from_str(&upload("/Docs", "a.png").await.text()).unwrap();
        assert_eq!(file.path, "/Docs/a.png");
        let twin: MediaResponse =
            serde_json::from_str(&upload("/Docs", "a.png").await.text()).unwrap();
        assert_eq!(twin.path, "/Docs/a (1).png");
        assert_eq!(upload("/Nope", "b.png").await.status_code(), 400);

        let renamed = path(
            post(
                "/api/internal/media/rename",
                json!({ "path": "/Docs/a.png", "name": "logo" }),
            )
            .await,
        );
        assert_eq!(renamed, "/Docs/logo.png", "a rename keeps the extension");

        let res = post(
            "/api/internal/media/copy",
            json!({ "paths": ["/Docs"], "target": "/Docs (1)" }),
        )
        .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        let res = post(
            "/api/internal/media/move",
            json!({ "paths": ["/Docs"], "target": "/Docs/x" }),
        )
        .await;
        assert_eq!(res.status_code(), 400, "missing target");
        let res = post(
            "/api/internal/media/move",
            json!({ "paths": ["/Docs (1)"], "target": "/Docs" }),
        )
        .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        let res = post(
            "/api/internal/media/move",
            json!({ "paths": ["/Docs"], "target": "/Docs/Docs (1)" }),
        )
        .await;
        assert_eq!(res.status_code(), 400, "a folder cannot go inside itself");

        let promo = path(
            post(
                "/api/internal/media/rename",
                json!({ "path": "/Docs", "name": "Promo" }),
            )
            .await,
        );
        assert_eq!(promo, "/Promo");
        assert_eq!(
            tree().await,
            [
                "/Promo",
                "/Promo/Docs (1)",
                "/Promo/Docs (1)/Docs",
                "/Promo/Docs (1)/Docs/a (1).png",
                "/Promo/Docs (1)/Docs/logo.png",
                "/Promo/a (1).png",
                "/Promo/logo.png",
            ]
        );
        // Links survive renames and moves; copies have their own bytes.
        assert_eq!(
            request
                .get(&format!("{}?download=1", file.url))
                .await
                .as_bytes()
                .as_ref(),
            png().as_slice()
        );

        let res = post("/api/internal/media/delete", json!({ "paths": ["/Promo"] })).await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        assert!(tree().await.is_empty());
        assert_eq!(request.get(&file.url).await.status_code(), 404);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn files_in_s3_stay_reachable_and_guard_the_bucket() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let put = |values: serde_json::Value| {
            let (k, v) = auth_header(&admin.token);
            request
                .put("/api/internal/settings")
                .add_header(k, v)
                .json(&json!({ "values": values }))
        };
        let usage = || async {
            let (k, v) = auth_header(&admin.token);
            let res = request
                .get("/api/internal/settings/storage/usage")
                .add_header(k, v)
                .await;
            serde_json::from_str::<StorageUsage>(&res.text()).unwrap()
        };

        // With no file in S3 yet, the bucket can change freely.
        let s3 = json!({
            "storage.s3_bucket": "lama",
            "storage.s3_access_key": "AKIA",
            "storage.s3_secret_key": "rahasia",
        });
        assert_eq!(put(s3).await.status_code(), 200);

        // A file uploaded while S3 was active, then the admin switched back to the server.
        medias::ActiveModel {
            name: ActiveValue::Set("lama.pdf".into()),
            folder: ActiveValue::Set("/".into()),
            storage_key: ActiveValue::Set("lama.pdf".into()),
            content_type: ActiveValue::Set("application/pdf".into()),
            size_bytes: ActiveValue::Set(3),
            driver: ActiveValue::Set("s3".into()),
            ..Default::default()
        }
        .insert(&ctx.db)
        .await
        .unwrap();
        let values = app_settings::Model::current(&ctx).await.unwrap();
        assert_eq!(values.storage_driver(), "local");
        assert!(
            medias::storage_for(&ctx, "s3", &values).is_ok(),
            "S3 files are read with the stored settings while uploads go to the server"
        );

        let u = usage().await;
        assert_eq!((u.local, u.s3, u.active.as_str()), (0, 1, "local"));

        let res = put(json!({ "storage.s3_bucket": "baru" })).await;
        assert_eq!(
            res.status_code(),
            400,
            "the file in the old bucket would be cut off"
        );
        assert!(res.text().contains("1 file"), "{}", res.text());
        let res = put(json!({ "storage.s3_access_key": "AKIA2" })).await;
        assert_eq!(
            res.status_code(),
            200,
            "rotating keys keeps the bucket: {}",
            res.text()
        );
    })
    .await;
}

#[tokio::test]
#[serial]
async fn nothing_to_move_when_every_file_is_in_the_active_storage() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let (k, v) = auth_header(&admin.token);
        request
            .post("/api/internal/media")
            .add_header(k, v)
            .multipart(form("a.png", png()))
            .await;
        let (k, v) = auth_header(&admin.token);
        let res = request
            .post("/api/internal/settings/storage/migrate")
            .add_header(k, v)
            .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        assert_eq!(res.text(), r#"{"queued":0}"#);
        assert_eq!(medias::Model::move_to_active(&ctx).await.unwrap(), 0);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn pdfs_open_in_the_browser_and_office_files_download() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let upload = |name: &'static str| {
            let (k, v) = auth_header(&admin.token);
            request
                .post("/api/internal/media")
                .add_header(k, v)
                .multipart(form(name, b"%PDF-1.4".to_vec()))
        };
        let pdf: MediaResponse = serde_json::from_str(&upload("a.pdf").await.text()).unwrap();
        let res = request.get(&pdf.url).await;
        let disposition = res.header("content-disposition");
        assert!(disposition.to_str().unwrap().starts_with("inline"));
        // Framed by the Media viewer, never by another site.
        assert_eq!(
            res.header("content-security-policy"),
            "frame-ancestors 'self'"
        );
        assert_eq!(res.header("x-frame-options"), "SAMEORIGIN");

        let docx: MediaResponse = serde_json::from_str(&upload("a.docx").await.text()).unwrap();
        let res = request.get(&docx.url).await;
        let disposition = res.header("content-disposition");
        assert!(disposition.to_str().unwrap().starts_with("attachment"));
        assert!(res
            .maybe_header("x-frame-options")
            .is_none_or(|v| v != "SAMEORIGIN"));
    })
    .await;
}
