use loco_rs::{environment::Environment, testing::prelude::*};
use serial_test::serial;
use starter::{
    app::App,
    controllers::dev,
    models::roles,
    views::auth::{LoginResponse, UserInfo},
};

use super::prepare_data::{self, auth_header};

#[test]
fn dev_login_is_never_enabled_in_production() {
    assert!(!dev::enabled(&Environment::Production));
    assert!(dev::enabled(&Environment::Development));
}

#[tokio::test]
#[serial]
async fn lists_users_and_logs_in_without_password() {
    request::<App, _, _>(|request, ctx| async move {
        let user = prepare_data::create_user(&ctx, "pick@example.com", roles::DEFAULT_ROLE).await;

        let res = request.get("/api/internal/dev/users").await;
        let users: Vec<UserInfo> = serde_json::from_str(&res.text()).unwrap();
        assert!(users.iter().any(|u| u.email == "pick@example.com"));

        let res = request
            .post("/api/internal/dev/login")
            .json(&serde_json::json!({ "userId": user.pid.to_string() }))
            .await;
        assert_eq!(res.status_code(), 200);
        let body: LoginResponse = serde_json::from_str(&res.text()).unwrap();
        let (k, v) = auth_header(&body.access_token.unwrap());
        assert_eq!(
            request
                .get("/api/internal/me/profile")
                .add_header(k, v)
                .await
                .status_code(),
            200
        );
    })
    .await;
}

#[tokio::test]
#[serial]
async fn wrong_password_says_so() {
    request::<App, _, _>(|request, _ctx| async move {
        let res = prepare_data::login(&request, "nobody@example.com", "whatever").await;
        assert_eq!(res.status_code(), 401);
        assert!(
            res.text().contains("Email atau kata sandi salah."),
            "{}",
            res.text()
        );
    })
    .await;
}
