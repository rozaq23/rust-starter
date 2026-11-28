use loco_rs::testing::prelude::*;
use sea_orm::IntoActiveModel;
use serial_test::serial;
use starter::{
    app::App,
    models::{roles, users},
    views::auth::{LoginResponse, MfaEnrollment, RecoveryCodes, SessionList, TokenResponse},
};
use totp_rs::{Builder, Secret};

use super::prepare_data::{self, auth_header, refresh_cookie, USER_PASSWORD};

fn totp_code(secret: &str, email: &str) -> String {
    Builder::new()
        .with_secret(Secret::try_from_base32(secret).unwrap())
        .with_skew(1)
        .with_issuer(Some("Starter"))
        .with_account_name(email)
        .build()
        .unwrap()
        .generate_current()
        .to_string()
}

#[tokio::test]
#[serial]
async fn login_returns_access_token_and_refresh_cookie() {
    request::<App, _, _>(|request, ctx| async move {
        prepare_data::create_user(&ctx, "a@example.com", roles::DEFAULT_ROLE).await;
        let res = prepare_data::login(&request, "a@example.com", USER_PASSWORD).await;
        assert_eq!(res.status_code(), 200);
        let cookie = res.cookie("refresh_token");
        assert!(cookie.http_only().unwrap_or(false));
        assert_eq!(cookie.path(), Some("/api/internal/auth"));
        let body: LoginResponse = serde_json::from_str(&res.text()).unwrap();
        assert!(!body.mfa_required);
        assert!(body.access_token.is_some());
        assert_eq!(
            body.user.unwrap().role.as_deref(),
            Some(roles::DEFAULT_ROLE)
        );
    })
    .await;
}

#[tokio::test]
#[serial]
async fn login_rejects_wrong_password_and_disabled_account() {
    request::<App, _, _>(|request, ctx| async move {
        let user = prepare_data::create_user(&ctx, "a@example.com", roles::DEFAULT_ROLE).await;
        let res = prepare_data::login(&request, "a@example.com", "wrong-password").await;
        assert_eq!(res.status_code(), 401);
        let res = prepare_data::login(&request, "nobody@example.com", USER_PASSWORD).await;
        assert_eq!(res.status_code(), 401);

        user.into_active_model()
            .set_active(&ctx.db, false)
            .await
            .unwrap();
        let res = prepare_data::login(&request, "a@example.com", USER_PASSWORD).await;
        assert_eq!(res.status_code(), 401);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn refresh_rotates_the_token_and_logout_ends_the_session() {
    request::<App, _, _>(|request, ctx| async move {
        let logged = prepare_data::init_employee(&request, &ctx).await;
        let (k, v) = refresh_cookie(&logged.refresh);
        let res = request
            .post("/api/internal/auth/refresh-token")
            .add_header(k, v)
            .await;
        assert_eq!(res.status_code(), 200);
        let body: TokenResponse = serde_json::from_str(&res.text()).unwrap();
        let rotated = res.cookie("refresh_token").value().to_string();
        assert_ne!(rotated, logged.refresh);

        // A refresh token is single-use.
        let (k, v) = refresh_cookie(&logged.refresh);
        let res = request
            .post("/api/internal/auth/refresh-token")
            .add_header(k, v)
            .await;
        assert_eq!(res.status_code(), 401);

        // Logout revokes the session: refresh fails and the access token stops working.
        let (k, v) = refresh_cookie(&rotated);
        let res = request
            .post("/api/internal/auth/logout")
            .add_header(k, v)
            .await;
        assert_eq!(res.status_code(), 200);
        let (k, v) = refresh_cookie(&rotated);
        let res = request
            .post("/api/internal/auth/refresh-token")
            .add_header(k, v)
            .await;
        assert_eq!(res.status_code(), 401);
        let (k, v) = auth_header(&body.access_token);
        let res = request
            .get("/api/internal/me/profile")
            .add_header(k, v)
            .await;
        assert_eq!(res.status_code(), 401);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn sessions_can_be_listed_and_revoked() {
    request::<App, _, _>(|request, ctx| async move {
        let first = prepare_data::init_employee(&request, &ctx).await;
        let second = prepare_data::login(&request, "employee@example.com", USER_PASSWORD).await;
        let second: LoginResponse = serde_json::from_str(&second.text()).unwrap();
        let second_token = second.access_token.unwrap();

        let (k, v) = auth_header(&first.token);
        let res = request
            .get("/api/internal/auth/sessions")
            .add_header(k, v)
            .await;
        let list: SessionList = serde_json::from_str(&res.text()).unwrap();
        assert_eq!(list.sessions.len(), 2);
        assert_eq!(list.sessions.iter().filter(|s| s.is_current).count(), 1);

        let (k, v) = auth_header(&first.token);
        let res = request
            .post("/api/internal/auth/revoke-sessions")
            .add_header(k, v)
            .await;
        assert_eq!(res.status_code(), 200);

        let (k, v) = auth_header(&second_token);
        let res = request
            .get("/api/internal/me/profile")
            .add_header(k, v)
            .await;
        assert_eq!(res.status_code(), 401, "the other session is gone");
        let (k, v) = auth_header(&first.token);
        let res = request
            .get("/api/internal/me/profile")
            .add_header(k, v)
            .await;
        assert_eq!(res.status_code(), 200, "the current session stays");
    })
    .await;
}

#[tokio::test]
#[serial]
async fn two_factor_enroll_login_and_recovery_code() {
    request::<App, _, _>(|request, ctx| async move {
        let logged = prepare_data::init_employee(&request, &ctx).await;
        let email = logged.user.email.clone();

        let (k, v) = auth_header(&logged.token);
        let res = request.post("/api/internal/auth/mfa/enroll").add_header(k, v).await;
        assert_eq!(res.status_code(), 200);
        let enrollment: MfaEnrollment = serde_json::from_str(&res.text()).unwrap();
        assert!(enrollment.otpauth_uri.starts_with("otpauth://totp/"));

        let (k, v) = auth_header(&logged.token);
        let res = request
            .post("/api/internal/auth/mfa/enroll/confirm")
            .add_header(k, v)
            .json(&serde_json::json!({ "code": "000000" }))
            .await;
        assert_eq!(res.status_code(), 400, "a wrong code does not enable 2FA");

        let (k, v) = auth_header(&logged.token);
        let res = request
            .post("/api/internal/auth/mfa/enroll/confirm")
            .add_header(k, v)
            .json(&serde_json::json!({ "code": totp_code(&enrollment.secret, &email) }))
            .await;
        assert_eq!(res.status_code(), 200);
        let codes: RecoveryCodes = serde_json::from_str(&res.text()).unwrap();
        assert_eq!(codes.recovery_codes.len(), 10);

        // Password alone is no longer enough.
        let res = prepare_data::login(&request, &email, USER_PASSWORD).await;
        let step: LoginResponse = serde_json::from_str(&res.text()).unwrap();
        assert!(step.mfa_required);
        assert!(step.access_token.is_none());
        let mfa_token = step.mfa_token.unwrap();

        let res = request
            .post("/api/internal/auth/mfa/verify")
            .json(&serde_json::json!({ "mfaToken": mfa_token, "code": "000000" }))
            .await;
        assert_eq!(res.status_code(), 401);

        let res = request
            .post("/api/internal/auth/mfa/verify")
            .json(&serde_json::json!({ "mfaToken": mfa_token, "code": totp_code(&enrollment.secret, &email) }))
            .await;
        assert_eq!(res.status_code(), 200);

        // A recovery code works exactly once.
        let recovery = &codes.recovery_codes[0];
        for expected in [200, 401] {
            let res = prepare_data::login(&request, &email, USER_PASSWORD).await;
            let step: LoginResponse = serde_json::from_str(&res.text()).unwrap();
            let res = request
                .post("/api/internal/auth/mfa/verify")
                .json(&serde_json::json!({ "mfaToken": step.mfa_token.unwrap(), "code": recovery }))
                .await;
            assert_eq!(res.status_code(), expected);
        }

        // The 2FA step token is not an access token.
        let (k, v) = auth_header(&mfa_token);
        let res = request.get("/api/internal/me/profile").add_header(k, v).await;
        assert_eq!(res.status_code(), 401);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn change_password_ends_every_session() {
    request::<App, _, _>(|request, ctx| async move {
        let logged = prepare_data::init_employee(&request, &ctx).await;

        let (k, v) = auth_header(&logged.token);
        let res = request
            .post("/api/internal/auth/change-password")
            .add_header(k, v)
            .json(&serde_json::json!({ "currentPassword": "nope", "newPassword": "new-password-1" }))
            .await;
        assert_eq!(res.status_code(), 400);

        let (k, v) = auth_header(&logged.token);
        let res = request
            .post("/api/internal/auth/change-password")
            .add_header(k, v)
            .json(&serde_json::json!({ "currentPassword": USER_PASSWORD, "newPassword": "new-password-1" }))
            .await;
        assert_eq!(res.status_code(), 200);

        let (k, v) = auth_header(&logged.token);
        assert_eq!(request.get("/api/internal/me/profile").add_header(k, v).await.status_code(), 401);
        let res = prepare_data::login(&request, "employee@example.com", "new-password-1").await;
        assert_eq!(res.status_code(), 200);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn admin_can_impersonate_but_not_a_super_admin() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let employee = prepare_data::create_user(&ctx, "e@example.com", roles::DEFAULT_ROLE).await;
        let other_admin =
            prepare_data::create_user(&ctx, "boss@example.com", roles::SUPER_ADMIN).await;

        let (k, v) = auth_header(&admin.token);
        let res = request
            .post("/api/internal/auth/impersonate")
            .add_header(k, v)
            .json(&serde_json::json!({ "userId": other_admin.pid.to_string() }))
            .await;
        assert_eq!(res.status_code(), 403);

        let (k, v) = auth_header(&admin.token);
        let res = request
            .post("/api/internal/auth/impersonate")
            .add_header(k, v)
            .json(&serde_json::json!({ "userId": employee.pid.to_string() }))
            .await;
        assert_eq!(res.status_code(), 200);
        let body: serde_json::Value = serde_json::from_str(&res.text()).unwrap();
        let token = body["accessToken"].as_str().unwrap();

        let (k, v) = auth_header(token);
        let res = request
            .get("/api/internal/me/profile")
            .add_header(k, v)
            .await;
        let profile: serde_json::Value = serde_json::from_str(&res.text()).unwrap();
        assert_eq!(profile["email"], "e@example.com");

        // While impersonating you have the target's permissions, not the admin's.
        let (k, v) = auth_header(token);
        assert_eq!(
            request
                .get("/api/internal/users")
                .add_header(k, v)
                .await
                .status_code(),
            403
        );
    })
    .await;
}

#[tokio::test]
#[serial]
async fn employee_cannot_impersonate() {
    request::<App, _, _>(|request, ctx| async move {
        let employee = prepare_data::init_employee(&request, &ctx).await;
        let target: users::Model =
            prepare_data::create_user(&ctx, "x@example.com", roles::DEFAULT_ROLE).await;
        let (k, v) = auth_header(&employee.token);
        let res = request
            .post("/api/internal/auth/impersonate")
            .add_header(k, v)
            .json(&serde_json::json!({ "userId": target.pid.to_string() }))
            .await;
        assert_eq!(res.status_code(), 403);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn repeated_wrong_passwords_lock_the_account() {
    request::<App, _, _>(|request, ctx| async move {
        prepare_data::create_user(&ctx, "lock@example.com", roles::DEFAULT_ROLE).await;
        // Default policy: 5 failures lock sign-in for 15 minutes.
        for _ in 0..4 {
            let res = prepare_data::login(&request, "lock@example.com", "wrong-password").await;
            assert_eq!(res.status_code(), 401);
        }
        let res = prepare_data::login(&request, "lock@example.com", "wrong-password").await;
        assert_eq!(res.status_code(), 429, "{}", res.text());
        assert!(res.text().contains("too_many_attempts"));

        // While locked, even the right password is refused.
        let res = prepare_data::login(&request, "lock@example.com", USER_PASSWORD).await;
        assert_eq!(res.status_code(), 429);

        // Unknown emails are throttled the same way (no account enumeration).
        for _ in 0..4 {
            prepare_data::login(&request, "ghost@example.com", "x").await;
        }
        let res = prepare_data::login(&request, "ghost@example.com", "x").await;
        assert_eq!(res.status_code(), 429);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn a_successful_login_resets_the_failure_count() {
    request::<App, _, _>(|request, ctx| async move {
        prepare_data::create_user(&ctx, "reset@example.com", roles::DEFAULT_ROLE).await;
        for _ in 0..4 {
            prepare_data::login(&request, "reset@example.com", "wrong-password").await;
        }
        let res = prepare_data::login(&request, "reset@example.com", USER_PASSWORD).await;
        assert_eq!(res.status_code(), 200);
        for _ in 0..4 {
            let res = prepare_data::login(&request, "reset@example.com", "wrong-password").await;
            assert_eq!(res.status_code(), 401, "the count started again from zero");
        }
    })
    .await;
}

#[tokio::test]
#[serial]
async fn repeated_wrong_2fa_codes_lock_the_code_step() {
    request::<App, _, _>(|request, ctx| async move {
        let logged = prepare_data::init_employee(&request, &ctx).await;
        let email = logged.user.email.clone();
        let (k, v) = auth_header(&logged.token);
        let res = request
            .post("/api/internal/auth/mfa/enroll")
            .add_header(k, v)
            .await;
        let enrollment: MfaEnrollment = serde_json::from_str(&res.text()).unwrap();
        let (k, v) = auth_header(&logged.token);
        request
            .post("/api/internal/auth/mfa/enroll/confirm")
            .add_header(k, v)
            .json(&serde_json::json!({ "code": totp_code(&enrollment.secret, &email) }))
            .await;

        let res = prepare_data::login(&request, &email, USER_PASSWORD).await;
        let step: LoginResponse = serde_json::from_str(&res.text()).unwrap();
        let mfa_token = step.mfa_token.unwrap();
        let verify = |code: String| {
            request
                .post("/api/internal/auth/mfa/verify")
                .json(&serde_json::json!({ "mfaToken": mfa_token, "code": code }))
        };
        for _ in 0..4 {
            assert_eq!(verify("000000".into()).await.status_code(), 401);
        }
        assert_eq!(verify("000000".into()).await.status_code(), 429);
        // Locked: the right code waits too.
        let res = verify(totp_code(&enrollment.secret, &email)).await;
        assert_eq!(res.status_code(), 429);
    })
    .await;
}
