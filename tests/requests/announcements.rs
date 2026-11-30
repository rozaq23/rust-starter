use chrono::{Duration, Utc};
use loco_rs::testing::prelude::*;
use serde_json::json;
use serial_test::serial;
use starter::{
    app::App,
    models::roles,
    views::announcements::{ActiveAnnouncement, AnnouncementResponse},
};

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
                .post("/api/internal/announcements")
                .add_header(k, v)
                .json(&body)
        };
        let active = |token: String| {
            let (k, v) = auth_header(&token);
            request
                .get("/api/internal/announcements/active")
                .add_header(k, v)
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
                    .get("/api/internal/announcements")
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
            request.post("/api/internal/announcements").add_header(k, v).json(&body)
        };

        let now = Utc::now();
        let bad = [
            json!({ "title": "x", "level": "info" }),
            json!({ "title": "Judul", "level": "loud" }),
            json!({ "title": "Judul", "level": "info", "display": "toast" }),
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

#[tokio::test]
#[serial]
async fn each_user_marks_announcements_read() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let employee = prepare_data::init_employee(&request, &ctx).await;
        let (k, v) = auth_header(&admin.token);
        let res = request
            .post("/api/internal/announcements")
            .add_header(k, v)
            .json(&json!({ "title": "Libur nasional", "level": "info", "display": "dialog" }))
            .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        let created: AnnouncementResponse = serde_json::from_str(&res.text()).unwrap();
        assert_eq!(created.display, "dialog");

        let active = |token: String| {
            let (k, v) = auth_header(&token);
            let request = &request;
            async move {
                let text = request
                    .get("/api/internal/announcements/active")
                    .add_header(k, v)
                    .await
                    .text();
                serde_json::from_str::<Vec<ActiveAnnouncement>>(&text).unwrap()
            }
        };
        let read = |token: String, ids: Vec<String>| {
            let (k, v) = auth_header(&token);
            request
                .post("/api/internal/announcements/read")
                .add_header(k, v)
                .json(&json!({ "ids": ids }))
        };

        let list = active(employee.token.clone()).await;
        assert_eq!(list.len(), 1);
        assert!(!list[0].is_read);
        assert_eq!(list[0].announcement.display, "dialog");

        // Reading is per user, and reading twice is fine.
        for _ in 0..2 {
            let res = read(employee.token.clone(), vec![created.id.clone()]).await;
            assert_eq!(res.status_code(), 200, "{}", res.text());
        }
        assert!(active(employee.token.clone()).await[0].is_read);
        assert!(!active(admin.token.clone()).await[0].is_read);

        // An edit makes it new again.
        let (k, v) = auth_header(&admin.token);
        let res = request
            .put(&format!("/api/internal/announcements/{}", created.id))
            .add_header(k, v)
            .json(&json!({ "title": "Libur nasional (diganti)", "level": "info", "display": "dialog" }))
            .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        assert!(!active(employee.token.clone()).await[0].is_read);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn dialogs_carry_a_youtube_video_and_strips_can_be_pinned() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let create = |body: serde_json::Value| {
            let (k, v) = auth_header(&admin.token);
            request.post("/api/internal/announcements").add_header(k, v).json(&body)
        };

        let res = create(json!({
            "title": "Video pelatihan",
            "level": "info",
            "youtubeUrl": "https://youtu.be/dQw4w9WgXcQ?si=x",
        }))
        .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        let video: AnnouncementResponse = serde_json::from_str(&res.text()).unwrap();
        assert_eq!(video.youtube_id.as_deref(), Some("dQw4w9WgXcQ"));
        assert_eq!(video.media_url, None);

        let res = create(json!({ "title": "Server dimatikan", "level": "danger", "display": "pinned" })).await;
        assert_eq!(res.status_code(), 200, "{}", res.text());

        let bad = [
            json!({ "title": "Judul", "level": "info", "youtubeUrl": "https://vimeo.com/1" }),
            json!({ "title": "Judul", "level": "info", "mediaId": "00000000-0000-0000-0000-00000000ffff" }),
            json!({
                "title": "Judul",
                "level": "info",
                "mediaId": "00000000-0000-0000-0000-00000000ffff",
                "youtubeUrl": "https://youtu.be/dQw4w9WgXcQ",
            }),
        ];
        for body in bad {
            assert_eq!(create(body.clone()).await.status_code(), 400, "{body}");
        }
    })
    .await;
}
