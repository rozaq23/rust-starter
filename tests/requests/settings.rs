use loco_rs::testing::prelude::*;
use serde_json::json;
use serial_test::serial;
use starter::{
    app::App,
    views::app_settings::{PublicSettings, SettingsPage},
};

use super::prepare_data::{self, auth_header, USER_PASSWORD};

#[tokio::test]
#[serial]
async fn public_settings_need_no_login_and_start_at_defaults() {
    request::<App, _, _>(|request, _ctx| async move {
        let res = request.get("/api/internal/settings/public").await;
        assert_eq!(res.status_code(), 200);
        let public: PublicSettings = serde_json::from_str(&res.text()).unwrap();
        assert_eq!(public.app_name, "Starter Admin");
        assert_eq!(public.timezone, "Asia/Jakarta");
        assert_eq!(public.theme, "tinta");
        assert_eq!(public.style, "standar");
    })
    .await;
}

#[tokio::test]
#[serial]
async fn only_permitted_users_see_and_change_settings() {
    request::<App, _, _>(|request, ctx| async move {
        let employee = prepare_data::init_employee(&request, &ctx).await;
        let (k, v) = auth_header(&employee.token);
        assert_eq!(
            request
                .get("/api/internal/settings")
                .add_header(k, v)
                .await
                .status_code(),
            403
        );

        let admin = prepare_data::init_admin(&request, &ctx).await;
        let (k, v) = auth_header(&admin.token);
        let page: SettingsPage = serde_json::from_str(
            &request
                .get("/api/internal/settings")
                .add_header(k, v)
                .await
                .text(),
        )
        .unwrap();
        let groups: Vec<_> = page.groups.iter().map(|g| g.key.as_str()).collect();
        assert_eq!(
            groups,
            [
                "general",
                "security",
                "display",
                "email",
                "storage",
                "notifications"
            ]
        );
    })
    .await;
}

#[tokio::test]
#[serial]
async fn each_settings_page_has_its_own_permission() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let (k, v) = auth_header(&admin.token);
        let res = request
            .post("/api/internal/roles")
            .add_header(k, v)
            .json(&json!({
                "key": "mailer",
                "name": "Mailer",
                "permissionKeys": ["core.settings.email.read", "core.settings.email.update"]
            }))
            .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        let mailer =
            prepare_data::init_user_login(&request, &ctx, "mailer@example.com", "mailer").await;

        let (k, v) = auth_header(&mailer.token);
        let page: SettingsPage = serde_json::from_str(
            &request
                .get("/api/internal/settings")
                .add_header(k, v)
                .await
                .text(),
        )
        .unwrap();
        let groups: Vec<_> = page.groups.iter().map(|g| g.key.as_str()).collect();
        assert_eq!(groups, ["email"]);

        let (k, v) = auth_header(&mailer.token);
        let res = request
            .put("/api/internal/settings")
            .add_header(k, v)
            .json(&json!({ "values": { "email.from_name": "Kantor" } }))
            .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());

        let (k, v) = auth_header(&mailer.token);
        let res = request
            .put("/api/internal/settings")
            .add_header(k, v)
            .json(&json!({ "values": { "general.app_name": "Lain" } }))
            .await;
        assert_eq!(res.status_code(), 403);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn updates_are_validated_saved_and_visible_at_once() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let put = |values: serde_json::Value| {
            let (k, v) = auth_header(&admin.token);
            request
                .put("/api/internal/settings")
                .add_header(k, v)
                .json(&json!({ "values": values }))
        };

        assert_eq!(put(json!({ "nope.key": 1 })).await.status_code(), 400);
        assert_eq!(
            put(json!({ "security.session_days": 0 }))
                .await
                .status_code(),
            400
        );
        assert_eq!(
            put(json!({ "general.app_name": "   " }))
                .await
                .status_code(),
            400
        );
        assert_eq!(
            put(json!({ "display.timezone": "Mars/Base" }))
                .await
                .status_code(),
            400
        );

        let res =
            put(json!({ "general.app_name": "  Toko Kita  ", "security.session_days": 7 })).await;
        assert_eq!(res.status_code(), 200, "{}", res.text());

        // The cache was invalidated: the public endpoint shows the new name right away.
        let public: PublicSettings =
            serde_json::from_str(&request.get("/api/internal/settings/public").await.text())
                .unwrap();
        assert_eq!(public.app_name, "Toko Kita");

        // The session-length setting drives the refresh cookie of the next login.
        let res = prepare_data::login(&request, "admin@example.com", USER_PASSWORD).await;
        let max_age = res.cookie("refresh_token").max_age().unwrap();
        assert_eq!(max_age.whole_days(), 7);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn required_2fa_blocks_everything_but_the_security_page() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let employee = prepare_data::init_employee(&request, &ctx).await;

        let (k, v) = auth_header(&admin.token);
        let res = request
            .put("/api/internal/settings")
            .add_header(k, v)
            .json(&json!({ "values": { "security.require_2fa": "super_admin" } }))
            .await;
        assert_eq!(res.status_code(), 200);

        // The super admin (no 2FA yet) is sent to set it up...
        let (k, v) = auth_header(&admin.token);
        let res = request.get("/api/internal/users").add_header(k, v).await;
        assert_eq!(res.status_code(), 403);
        assert!(res.text().contains("mfa_required"), "{}", res.text());
        let (k, v) = auth_header(&admin.token);
        let profile: serde_json::Value = serde_json::from_str(
            &request
                .get("/api/internal/me/profile")
                .add_header(k, v)
                .await
                .text(),
        )
        .unwrap();
        assert_eq!(profile["mfaSetupRequired"], true);
        // ...and can still reach what that needs.
        let (k, v) = auth_header(&admin.token);
        assert_eq!(
            request
                .post("/api/internal/auth/mfa/enroll")
                .add_header(k, v)
                .await
                .status_code(),
            200
        );

        // Policy "super_admin" leaves other users alone.
        let (k, v) = auth_header(&employee.token);
        let profile: serde_json::Value = serde_json::from_str(
            &request
                .get("/api/internal/me/profile")
                .add_header(k, v)
                .await
                .text(),
        )
        .unwrap();
        assert_eq!(profile["mfaSetupRequired"], false);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn responses_carry_security_headers() {
    request::<App, _, _>(|request, _ctx| async move {
        let res = request.get("/api/internal/settings/public").await;
        let csp = res.header("content-security-policy");
        let csp = csp.to_str().unwrap();
        assert!(csp.contains("script-src 'self'") && csp.contains("frame-ancestors 'none'"));
        assert_eq!(res.header("x-frame-options"), "deny");
        assert_eq!(res.header("x-content-type-options"), "nosniff");
        // Plain http outside production: no HSTS.
        assert!(res.maybe_header("strict-transport-security").is_none());
    })
    .await;
}

#[tokio::test]
#[serial]
async fn the_theme_is_one_of_the_presets() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let put = |theme: &str| {
            let (k, v) = auth_header(&admin.token);
            request
                .put("/api/internal/settings")
                .add_header(k, v)
                .json(&serde_json::json!({ "values": { "display.theme": theme } }))
        };
        assert_eq!(put("bukan-tema").await.status_code(), 400);
        assert_eq!(put("samudra").await.status_code(), 200);
        let public: PublicSettings =
            serde_json::from_str(&request.get("/api/internal/settings/public").await.text())
                .unwrap();
        assert_eq!(public.theme, "samudra");
    })
    .await;
}
