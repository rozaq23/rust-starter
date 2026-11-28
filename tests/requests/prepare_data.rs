use axum::http::{header, HeaderName, HeaderValue};
use loco_rs::{app::AppContext, TestServer};
use starter::{
    models::{roles, users},
    views::auth::LoginResponse,
};

pub const USER_PASSWORD: &str = "password123";

pub struct LoggedInUser {
    pub user: users::Model,
    pub token: String,
    /// Value of the `refresh_token` cookie.
    pub refresh: String,
}

/// Create a user holding `role_key`.
pub async fn create_user(ctx: &AppContext, email: &str, role_key: &str) -> users::Model {
    let user = users::Model::create_with_password(
        &ctx.db,
        &users::RegisterParams {
            name: email.to_string(),
            email: email.to_string(),
            password: USER_PASSWORD.to_string(),
        },
    )
    .await
    .unwrap();
    let role = roles::Model::find_by_key(&ctx.db, role_key).await.unwrap();
    user.set_roles(&ctx.db, &[role.id]).await.unwrap();
    user
}

pub async fn login(request: &TestServer, email: &str, password: &str) -> axum_test::TestResponse {
    request
        .post("/api/internal/auth/login")
        .json(&serde_json::json!({ "email": email, "password": password }))
        .await
}

/// Create a user with `role_key` and log in.
pub async fn init_user_login(
    request: &TestServer,
    ctx: &AppContext,
    email: &str,
    role_key: &str,
) -> LoggedInUser {
    let user = create_user(ctx, email, role_key).await;
    let response = login(request, email, USER_PASSWORD).await;
    assert_eq!(response.status_code(), 200, "{}", response.text());
    let refresh = response.cookie("refresh_token").value().to_string();
    let body: LoginResponse = serde_json::from_str(&response.text()).unwrap();
    LoggedInUser {
        user,
        token: body.access_token.unwrap(),
        refresh,
    }
}

pub async fn init_admin(request: &TestServer, ctx: &AppContext) -> LoggedInUser {
    init_user_login(request, ctx, "admin@example.com", roles::SUPER_ADMIN).await
}

pub async fn init_employee(request: &TestServer, ctx: &AppContext) -> LoggedInUser {
    init_user_login(request, ctx, "employee@example.com", roles::DEFAULT_ROLE).await
}

pub fn auth_header(token: &str) -> (HeaderName, HeaderValue) {
    (
        header::AUTHORIZATION,
        HeaderValue::from_str(&format!("Bearer {token}")).unwrap(),
    )
}

pub fn refresh_cookie(refresh: &str) -> (HeaderName, HeaderValue) {
    (
        header::COOKIE,
        HeaderValue::from_str(&format!("refresh_token={refresh}")).unwrap(),
    )
}
