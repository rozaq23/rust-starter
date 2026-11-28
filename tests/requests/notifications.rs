use loco_rs::testing::prelude::*;
use serde_json::json;
use serial_test::serial;
use starter::{
    app::App,
    models::roles,
    views::notifications::{ChannelResult, NotificationFeed},
};

use super::prepare_data::{self, auth_header};

fn emails_sent(ctx: &loco_rs::app::AppContext) -> usize {
    ctx.mailer.as_ref().unwrap().deliveries().count
}

#[tokio::test]
#[serial]
async fn a_role_change_notifies_the_user_in_app_and_by_email() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let employee = prepare_data::init_employee(&request, &ctx).await;
        let feed = |token: String| {
            let (k, v) = auth_header(&token);
            request.get("/api/internal/notifications").add_header(k, v)
        };

        let (k, v) = auth_header(&admin.token);
        let res = request
            .put(&format!("/api/internal/users/{}/roles", employee.user.pid))
            .add_header(k, v)
            .json(&json!({ "roleIds": [roles::Model::find_by_key(&ctx.db, roles::SUPER_ADMIN).await.unwrap().pid] }))
            .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        assert_eq!(emails_sent(&ctx), 1);

        let mine: NotificationFeed = serde_json::from_str(&feed(employee.token.clone()).await.text()).unwrap();
        assert_eq!(mine.unread, 1);
        assert_eq!(mine.items[0].title, "Peran Anda diubah");
        // Nobody else sees it.
        let theirs: NotificationFeed = serde_json::from_str(&feed(admin.token.clone()).await.text()).unwrap();
        assert_eq!(theirs.items.len(), 0);

        let (k, v) = auth_header(&employee.token);
        request
            .post(&format!("/api/internal/notifications/{}/read", mine.items[0].id))
            .add_header(k, v)
            .await;
        let mine: NotificationFeed = serde_json::from_str(&feed(employee.token.clone()).await.text()).unwrap();
        assert_eq!(mine.unread, 0);
        assert!(mine.items[0].read);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn contacts_are_validated_and_the_test_button_reports_each_channel() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let contacts = |whatsapp: &str| {
            let (k, v) = auth_header(&admin.token);
            request
                .put("/api/internal/me/contacts")
                .add_header(k, v)
                .json(&json!({ "whatsappNumber": whatsapp, "telegramChatId": "" }))
        };
        assert_eq!(contacts("0812345678").await.status_code(), 400);
        let res = contacts("+62 812-3456-7890").await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        assert!(res.text().contains("\"whatsappNumber\":\"6281234567890\""));

        let (k, v) = auth_header(&admin.token);
        let res = request
            .post("/api/internal/settings/notifications/test")
            .add_header(k, v)
            .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        let results: Vec<ChannelResult> = serde_json::from_str(&res.text()).unwrap();
        let channels: Vec<&str> = results.iter().map(|r| r.channel.as_str()).collect();
        // No Telegram/WhatsApp gateway is set up, so only these two run.
        assert_eq!(channels, ["In-app", "Email"]);
        assert!(results.iter().all(|r| r.ok));
    })
    .await;
}
