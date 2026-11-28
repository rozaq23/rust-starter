use loco_rs::testing::prelude::*;
use serde_json::json;
use serial_test::serial;
use starter::{
    app::App,
    models::{app_settings, roles, users},
    views::app_settings::SettingsPage,
};

use super::prepare_data::{self, auth_header};

fn sent(ctx: &loco_rs::app::AppContext) -> usize {
    ctx.mailer.as_ref().unwrap().deliveries().count
}

#[tokio::test]
#[serial]
async fn forgot_password_emails_a_link_that_resets_once() {
    request::<App, _, _>(|request, ctx| async move {
        prepare_data::create_user(&ctx, "lupa@example.com", roles::DEFAULT_ROLE).await;
        let forgot = |email: &str| {
            request
                .post("/api/internal/auth/forgot")
                .json(&json!({ "email": email }))
        };

        // Unknown emails get the same answer and no email.
        assert_eq!(forgot("nobody@example.com").await.status_code(), 200);
        assert_eq!(sent(&ctx), 0);

        assert_eq!(forgot("lupa@example.com").await.status_code(), 200);
        assert_eq!(sent(&ctx), 1);
        // A second request within a minute sends nothing new.
        forgot("lupa@example.com").await;
        assert_eq!(sent(&ctx), 1);

        let token = users::Model::find_by_email(&ctx.db, "lupa@example.com")
            .await
            .unwrap()
            .reset_token
            .unwrap();
        let reset = |password: &str| {
            request
                .post("/api/internal/auth/reset")
                .json(&json!({ "token": token, "password": password }))
        };
        assert_eq!(reset("short").await.status_code(), 400);
        assert_eq!(reset("brand-new-pass").await.status_code(), 200);
        assert_eq!(
            reset("brand-new-pass").await.status_code(),
            400,
            "a link works once"
        );
        let res = prepare_data::login(&request, "lupa@example.com", "brand-new-pass").await;
        assert_eq!(res.status_code(), 200);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn an_invited_user_sets_a_password_through_the_link() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let (k, v) = auth_header(&admin.token);
        let res = request
            .post("/api/internal/users/invite")
            .add_header(k, v)
            .json(&json!({ "email": "baru@example.com", "name": "Orang Baru" }))
            .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        assert_eq!(sent(&ctx), 1);

        let user = users::Model::find_by_email(&ctx.db, "baru@example.com")
            .await
            .unwrap();
        assert!(user.invite_pending());
        let token = user.email_verification_token.clone().unwrap();
        let accept = |password: &str| {
            request
                .post("/api/internal/auth/accept-invite")
                .json(&json!({ "token": token, "password": password }))
        };

        assert_eq!(accept("my-first-pass").await.status_code(), 200);
        let res = prepare_data::login(&request, "baru@example.com", "my-first-pass").await;
        assert_eq!(res.status_code(), 200);

        // Accepted: no second acceptance, no resend.
        assert_eq!(accept("another-pass").await.status_code(), 400);
        let (k, v) = auth_header(&admin.token);
        let res = request
            .post(&format!("/api/internal/users/{}/resend-invite", user.pid))
            .add_header(k, v)
            .await;
        assert_eq!(res.status_code(), 400);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn the_smtp_password_never_leaves_the_server() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let put = |values: serde_json::Value| {
            let (k, v) = auth_header(&admin.token);
            request
                .put("/api/internal/settings")
                .add_header(k, v)
                .json(&json!({ "values": values }))
        };
        let secret_field = |page: &SettingsPage| {
            page.groups
                .iter()
                .flat_map(|g| &g.fields)
                .find(|f| f.id == "email.smtp_password")
                .map(|f| (f.value.clone(), f.is_set))
                .unwrap()
        };

        let res = put(json!({ "email.smtp_password": "s3cret" })).await;
        let page: SettingsPage = serde_json::from_str(&res.text()).unwrap();
        assert_eq!(secret_field(&page), (json!(""), true));

        // Saving the form with the secret left empty keeps it.
        put(json!({ "email.smtp_password": "", "email.from_name": "Tim" })).await;
        let values = app_settings::Model::current(&ctx).await.unwrap();
        assert_eq!(values.get("email.smtp_password"), json!("s3cret"));
    })
    .await;
}

#[tokio::test]
#[serial]
async fn a_test_email_goes_to_the_admin() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let (k, v) = auth_header(&admin.token);
        let res = request
            .post("/api/internal/settings/email/test")
            .add_header(k, v)
            .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        assert_eq!(sent(&ctx), 1);
    })
    .await;
}
