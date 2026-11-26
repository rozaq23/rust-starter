use chrono::{Duration, Utc};
use loco_rs::testing::prelude::*;
use serde_json::json;
use serial_test::serial;
use starter::{app::App, models::roles, views::announcements::AnnouncementResponse};

use super::prepare_data::{self, auth_header};

#[tokio::test]
#[serial]
async fn banners_follow_roles_and_schedule() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let employee = prepare_data::init_employee(&request, &ctx).await;
        let super_admin = roles::Model::find_by_key(&ctx.db, roles::SUPER_ADMIN)
            .await
            .unwrap()
            .pid
            .to_string();
        let create = |body: serde_json::Value| {
            let (k, v) = auth_header(&admin.token);
            request
                .post("/api/announcements")
                .add_header(k, v)
                .json(&body)
        };
        let active = |token: String| {
            let (k, v) = auth_header(&token);
            request.get("/api/announcements/active").add_header(k, v)
        };
        let titles = |text: String| -> Vec<String> {
            serde_json::from_str::<Vec<AnnouncementResponse>>(&text)
                .unwrap()
                .into_iter()
                .map(|a| a.title)
                .collect()
        };

        let res = create(json!({ "title": "Untuk semua", "level": "info" })).await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        create(json!({ "title": "Khusus admin", "level": "warning", "roleIds": [super_admin] }))
            .await;
        create(json!({
            "title": "Nanti",
            "level": "info",
            "startsAt": (Utc::now() + Duration::days(1)).to_rfc3339(),
        }))
        .await;
        create(json!({
            "title": "Sudah lewat",
            "level": "info",
            "endsAt": (Utc::now() - Duration::hours(1)).to_rfc3339(),
        }))
        .await;

        assert_eq!(
            titles(active(admin.token.clone()).await.text()),
            ["Khusus admin", "Untuk semua"]
        );
        assert_eq!(
            titles(active(employee.token.clone()).await.text()),
            ["Untuk semua"]
        );

        // The admin page lists everything.
        let (k, v) = auth_header(&admin.token);
        assert_eq!(
            titles(
                request
                    .get("/api/announcements")
                    .add_header(k, v)
                    .await
                    .text()
            )
            .len(),
            4
        );
    })
    .await;
}

#[tokio::test]
#[serial]
async fn input_and_permissions_are_checked() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let employee = prepare_data::init_employee(&request, &ctx).await;
        let create = |token: &str, body: serde_json::Value| {
            let (k, v) = auth_header(token);
            request.post("/api/announcements").add_header(k, v).json(&body)
        };

        let now = Utc::now();
        let bad = [
            json!({ "title": "x", "level": "info" }),
            json!({ "title": "Judul", "level": "loud" }),
            json!({ "title": "Judul", "level": "info", "roleIds": ["00000000-0000-0000-0000-00000000ffff"] }),
            json!({ "title": "Judul", "level": "info", "startsAt": now.to_rfc3339(), "endsAt": (now - Duration::hours(1)).to_rfc3339() }),
        ];
        for body in bad {
            assert_eq!(create(&admin.token, body.clone()).await.status_code(), 400, "{body}");
        }
        let res = create(&employee.token, json!({ "title": "Judul", "level": "info" })).await;
        assert_eq!(res.status_code(), 403);
    })
    .await;
}
