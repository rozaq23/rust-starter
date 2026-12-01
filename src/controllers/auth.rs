//! Sign-in for the admin SPA.
//!
//! A login opens a *session*: a short-lived JWT access token (`auth.jwt.expiration`)
//! returned in the body, plus a long-lived, single-use refresh token in an httpOnly
//! cookie scoped to `/api/internal/auth`. The SPA keeps the access token in memory and calls
//! `refresh-token` to get a new one (the cookie rotates each time).

use axum::http::HeaderMap;
use axum_extra::extract::cookie::{Cookie, CookieJar, SameSite};
use loco_rs::{auth::jwt::JWT as JwtSigner, prelude::*};
use serde::Deserialize;
use serde_json::{json, Map};

use crate::{
    controllers::access::{self, IMPERSONATOR_CLAIM, SESSION_CLAIM},
    data::settings::Settings,
    mailers::account::{Account, Template},
    models::{app_settings, login_throttle, notifications},
    models::{sessions, users, users::LoginParams},
    views::auth::{
        CurrentResponse, ImpersonationResponse, LoginResponse, MfaEnrollment, MfaStatus,
        RecoveryCodes, SessionList, TokenResponse, UserInfo,
    },
};

const REFRESH_COOKIE: &str = "refresh_token";
const REFRESH_COOKIE_PATH: &str = "/api/internal/auth";
/// Seconds a user has to type their 2FA code after the password step.
const MFA_TOKEN_SECONDS: u64 = 300;
/// Shortest accepted password (self-service and admin resets).
pub const MIN_PASSWORD_LENGTH: usize = 8;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MfaVerifyParams {
    pub mfa_token: String,
    pub code: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChangePasswordParams {
    pub current_password: String,
    pub new_password: String,
}

#[derive(Debug, Deserialize)]
pub struct CodeParams {
    pub code: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RevokeSessionParams {
    pub session_id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImpersonateParams {
    pub user_id: String,
}

/// The 2FA step token is signed with a key derived from the JWT secret, so it can
/// never be mistaken for (or used as) an access token.
fn mfa_signer(ctx: &AppContext) -> Result<JwtSigner> {
    use base64::Engine;
    // Loco base64-decodes the secret, so the derived key must be valid base64 too.
    let secret = &ctx.config.get_jwt_config()?.secret;
    let derived = base64::engine::general_purpose::STANDARD.encode(format!("{secret}:mfa"));
    Ok(JwtSigner::new(&derived))
}

/// `secure` comes from the deployment config, `days` from the session-length setting.
fn refresh_cookie(token: String, secure: bool, days: i64) -> Cookie<'static> {
    Cookie::build((REFRESH_COOKIE, token))
        .path(REFRESH_COOKIE_PATH)
        .http_only(true)
        .secure(secure)
        .same_site(SameSite::Strict)
        .max_age(time::Duration::days(days))
        .build()
}

fn cleared_cookie(ctx: &AppContext) -> Result<Cookie<'static>> {
    let secure = Settings::from_context(ctx)?.secure_cookies;
    Ok(refresh_cookie(String::new(), secure, 0))
}

fn access_token(
    ctx: &AppContext,
    user: &users::Model,
    session: &sessions::Model,
) -> Result<String> {
    let jwt = ctx.config.get_jwt_config()?;
    let mut claims = Map::new();
    claims.insert(SESSION_CLAIM.into(), json!(session.pid.to_string()));
    Ok(user.generate_jwt_with(&jwt.secret, jwt.expiration, claims)?)
}

/// Open a session: access token in the body, refresh token in the cookie.
pub(crate) async fn start_session(
    ctx: &AppContext,
    user: &users::Model,
    headers: &HeaderMap,
) -> Result<Response> {
    let secure = Settings::from_context(ctx)?.secure_cookies;
    let days = app_settings::Model::current(ctx).await?.session_days();
    let (ip, agent) = access::client_info(headers);
    let (session, refresh) = sessions::Model::start(&ctx.db, user.id, ip, agent, days).await?;
    access::Client::from_headers(headers)
        .audit(ctx, Some(&user.email), "auth.login", None, None)
        .await?;
    let roles = user.roles(&ctx.db).await?;
    format::render()
        .cookies(&[refresh_cookie(refresh, secure, days)])?
        .json(LoginResponse {
            mfa_required: false,
            mfa_token: None,
            access_token: Some(access_token(ctx, user, &session)?),
            user: Some(UserInfo::new(user, &roles)),
        })
}

/// A 2FA code: the current TOTP code, or (when `allow_recovery`) an unused recovery code.
/// Attempts are throttled per user: 429 once the account's code entry is locked.
async fn check_mfa_code(
    ctx: &AppContext,
    user: &users::Model,
    code: &str,
    allow_recovery: bool,
) -> Result<bool> {
    let key = login_throttle::mfa_key(&user.pid.to_string());
    if let Some(seconds) = login_throttle::locked_for(ctx, &key).await? {
        return access::too_many_attempts(seconds);
    }
    let issuer = app_settings::Model::current(ctx).await?.app_name();
    let ok = user.verify_totp(&issuer, code)
        || (allow_recovery
            && user
                .clone()
                .into_active_model()
                .consume_recovery_code(&ctx.db, code)
                .await?);
    if ok {
        login_throttle::reset(ctx, &key).await?;
    } else if let Some(seconds) = login_throttle::record_failure(ctx, &key).await? {
        return access::too_many_attempts(seconds);
    }
    Ok(ok)
}

#[debug_handler]
async fn login(
    State(ctx): State<AppContext>,
    headers: HeaderMap,
    Json(params): Json<LoginParams>,
) -> Result<Response> {
    let key = login_throttle::login_key(&params.email);
    if let Some(seconds) = login_throttle::locked_for(&ctx, &key).await? {
        return access::too_many_attempts(seconds);
    }
    let user = match users::Model::find_by_email(&ctx.db, &params.email).await {
        Ok(user) if user.verify_password(&params.password) && !user.is_archived() => user,
        // Unknown emails count too, so a lock never tells whether an account exists.
        _ => {
            access::Client::from_headers(&headers)
                .audit(
                    &ctx,
                    Some(params.email.trim()),
                    "auth.login_failed",
                    None,
                    None,
                )
                .await?;
            if let Some(seconds) = login_throttle::record_failure(&ctx, &key).await? {
                tracing::warn!(
                    email = params.email,
                    "sign-in locked after repeated failures"
                );
                return access::too_many_attempts(seconds);
            }
            return access::unauthenticated("Email atau kata sandi salah.");
        }
    };
    login_throttle::reset(&ctx, &key).await?;
    if !user.is_active {
        return access::unauthenticated("Akun ini dinonaktifkan.");
    }
    if user.mfa_enabled() {
        let token = mfa_signer(&ctx)?
            .generate_token(MFA_TOKEN_SECONDS, user.pid.to_string(), Map::new())
            .map_err(|e| Error::Any(e.into()))?;
        return format::json(LoginResponse {
            mfa_required: true,
            mfa_token: Some(token),
            access_token: None,
            user: None,
        });
    }
    start_session(&ctx, &user, &headers).await
}

/// Second login step when 2FA is on.
#[debug_handler]
async fn mfa_verify(
    State(ctx): State<AppContext>,
    headers: HeaderMap,
    Json(params): Json<MfaVerifyParams>,
) -> Result<Response> {
    let Ok(claims) = mfa_signer(&ctx)?.validate(&params.mfa_token) else {
        return access::unauthenticated("Langkah masuk kedaluwarsa. Silakan masuk lagi.");
    };
    let Ok(user) = users::Model::find_by_pid(&ctx.db, &claims.claims.pid).await else {
        return access::unauthenticated("Langkah masuk kedaluwarsa. Silakan masuk lagi.");
    };
    if !user.can_sign_in() || !user.mfa_enabled() {
        return access::unauthenticated("Langkah masuk kedaluwarsa. Silakan masuk lagi.");
    }
    if !check_mfa_code(&ctx, &user, &params.code, true).await? {
        access::Client::from_headers(&headers)
            .audit(
                &ctx,
                Some(&user.email),
                "auth.login_failed",
                None,
                Some(json!({ "step": "2fa" })),
            )
            .await?;
        return access::unauthenticated("Kode verifikasi salah.");
    }
    start_session(&ctx, &user, &headers).await
}

/// New access token from the refresh cookie; the refresh token rotates.
#[debug_handler]
async fn refresh_token(State(ctx): State<AppContext>, jar: CookieJar) -> Result<Response> {
    let session = match jar.get(REFRESH_COOKIE) {
        Some(cookie) => sessions::Model::find_by_token(&ctx.db, cookie.value())
            .await
            .ok(),
        None => None,
    };
    let Some(session) = session else {
        return format::render()
            .status(401)
            .cookies(&[cleared_cookie(&ctx)?])?
            .json(json!({"error": "unauthorized", "description": "No active session."}));
    };
    let user = users::Entity::find_by_id(session.user_id)
        .one(&ctx.db)
        .await?;
    let Some(user) = user.filter(users::Model::can_sign_in) else {
        session.into_active_model().revoke(&ctx.db).await?;
        return format::render()
            .status(401)
            .cookies(&[cleared_cookie(&ctx)?])?
            .json(json!({"error": "unauthorized", "description": "No active session."}));
    };
    let secure = Settings::from_context(&ctx)?.secure_cookies;
    let days = app_settings::Model::current(&ctx).await?.session_days();
    let (session, refresh) = session.into_active_model().rotate(&ctx.db, days).await?;
    let roles = user.roles(&ctx.db).await?;
    format::render()
        .cookies(&[refresh_cookie(refresh, secure, days)])?
        .json(TokenResponse {
            access_token: access_token(&ctx, &user, &session)?,
            user: UserInfo::new(&user, &roles),
        })
}

#[debug_handler]
async fn logout(
    State(ctx): State<AppContext>,
    client: access::Client,
    jar: CookieJar,
) -> Result<Response> {
    if let Some(cookie) = jar.get(REFRESH_COOKIE) {
        if let Ok(session) = sessions::Model::find_by_token(&ctx.db, cookie.value()).await {
            let user = users::Entity::find_by_id(session.user_id)
                .one(&ctx.db)
                .await?;
            session.into_active_model().revoke(&ctx.db).await?;
            client
                .audit(
                    &ctx,
                    user.as_ref().map(|u| u.email.as_str()),
                    "auth.logout",
                    None,
                    None,
                )
                .await?;
        }
    }
    format::render()
        .cookies(&[cleared_cookie(&ctx)?])?
        .json(json!({}))
}

/// Change your own password; every session (this one too) ends.
#[debug_handler]
async fn change_password(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Json(params): Json<ChangePasswordParams>,
) -> Result<Response> {
    let user = access::current_user(&ctx, &auth).await?;
    if access::is_impersonating(&auth.claims) {
        return access::forbidden("Not available while impersonating.");
    }
    if !user.verify_password(&params.current_password) {
        return bad_request("The current password is wrong.");
    }
    if params.new_password.chars().count() < MIN_PASSWORD_LENGTH {
        return bad_request("The new password must be at least 8 characters.");
    }
    let user = user
        .into_active_model()
        .reset_password(&ctx.db, &params.new_password)
        .await?;
    sessions::Model::revoke_all_for_user(&ctx.db, user.id, None).await?;
    client
        .audit(&ctx, Some(&user.email), "auth.password_changed", None, None)
        .await?;
    notifications::emit(
        &ctx,
        "core.account.security.password_changed",
        &notifications::Message {
            title: "Kata sandi Anda diganti",
            body: Some("Semua sesi telah dikeluarkan. Bila ini bukan Anda, segera hubungi admin."),
            url: Some("/account/security"),
        },
        Some(&user),
    )
    .await?;
    format::json(json!({}))
}

#[debug_handler]
async fn mfa_status(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    let user = access::current_user(&ctx, &auth).await?;
    format::json(MfaStatus {
        enabled: user.mfa_enabled(),
    })
}

/// Step 1 of turning 2FA on: a new secret to scan.
#[debug_handler]
async fn mfa_enroll(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    let user = access::current_user(&ctx, &auth).await?;
    if access::is_impersonating(&auth.claims) {
        return access::forbidden("Not available while impersonating.");
    }
    if user.mfa_enabled() {
        return bad_request("Two-factor authentication is already on.");
    }
    let settings = app_settings::Model::current(&ctx).await?;
    let user = user
        .into_active_model()
        .begin_mfa_enrollment(&ctx.db)
        .await?;
    format::json(MfaEnrollment {
        secret: user.mfa_secret.clone().unwrap_or_default(),
        otpauth_uri: user.mfa_otpauth_uri(&settings.app_name())?,
    })
}

/// Step 2: confirm with a code from the app; returns the recovery codes once.
#[debug_handler]
async fn mfa_enroll_confirm(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Json(params): Json<CodeParams>,
) -> Result<Response> {
    let user = access::current_user(&ctx, &auth).await?;
    if user.mfa_enabled() {
        return bad_request("Two-factor authentication is already on.");
    }
    if !check_mfa_code(&ctx, &user, &params.code, false).await? {
        return bad_request("Kode verifikasi salah.");
    }
    let (user, codes) = user.into_active_model().enable_mfa(&ctx.db).await?;
    client
        .audit(&ctx, Some(&user.email), "auth.mfa_enabled", None, None)
        .await?;
    format::json(RecoveryCodes {
        recovery_codes: codes,
    })
}

#[debug_handler]
async fn mfa_disable(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Json(params): Json<CodeParams>,
) -> Result<Response> {
    let user = access::current_user(&ctx, &auth).await?;
    if access::is_impersonating(&auth.claims) {
        return access::forbidden("Not available while impersonating.");
    }
    if !user.mfa_enabled() {
        return bad_request("Two-factor authentication is off.");
    }
    if !check_mfa_code(&ctx, &user, &params.code, true).await? {
        return bad_request("Invalid verification code.");
    }
    client
        .audit(&ctx, Some(&user.email), "auth.mfa_disabled", None, None)
        .await?;
    notifications::emit(
        &ctx,
        "core.account.security.mfa_disabled",
        &notifications::Message {
            title: "Verifikasi dua langkah dimatikan",
            body: Some("Akun Anda kini hanya dilindungi kata sandi. Bila ini bukan Anda, segera hubungi admin."),
            url: Some("/account/security"),
        },
        Some(&user),
    )
    .await?;
    user.into_active_model().disable_mfa(&ctx.db).await?;
    format::json(json!({}))
}

#[debug_handler]
async fn list_sessions(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    let user = access::current_user(&ctx, &auth).await?;
    let sessions = sessions::Model::live_for_user(&ctx.db, user.id).await?;
    format::json(SessionList::new(
        &sessions,
        access::session_pid(&auth.claims),
    ))
}

#[debug_handler]
async fn revoke_session(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Json(params): Json<RevokeSessionParams>,
) -> Result<Response> {
    let user = access::current_user(&ctx, &auth).await?;
    let pid = Uuid::parse_str(&params.session_id).map_err(|_| Error::NotFound)?;
    let session = sessions::Model::find_by_pid(&ctx.db, &pid).await?;
    if session.user_id != user.id {
        return Err(Error::NotFound);
    }
    session.into_active_model().revoke(&ctx.db).await?;
    client
        .audit(
            &ctx,
            Some(&user.email),
            "auth.sessions_revoked",
            None,
            Some(json!({ "scope": "one" })),
        )
        .await?;
    format::json(json!({}))
}

/// End every session except the current one.
#[debug_handler]
async fn revoke_other_sessions(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
) -> Result<Response> {
    let user = access::current_user(&ctx, &auth).await?;
    let keep = match access::session_pid(&auth.claims) {
        Some(pid) => Some(sessions::Model::find_by_pid(&ctx.db, &pid).await?.id),
        None => None,
    };
    sessions::Model::revoke_all_for_user(&ctx.db, user.id, keep).await?;
    client
        .audit(
            &ctx,
            Some(&user.email),
            "auth.sessions_revoked",
            None,
            Some(json!({ "scope": "others" })),
        )
        .await?;
    format::json(json!({}))
}

/// Sign in as another user: a short access token, no refresh, no session.
#[debug_handler]
async fn impersonate(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Json(params): Json<ImpersonateParams>,
) -> Result<Response> {
    let admin = access::authorize(&ctx, &auth, "core.iam.users.impersonate").await?;
    if access::is_impersonating(&auth.claims) {
        return bad_request("Stop the current impersonation first.");
    }
    let target = users::Model::find_by_pid(&ctx.db, &params.user_id).await?;
    if target.id == admin.id {
        return bad_request("You cannot impersonate yourself.");
    }
    if !target.can_sign_in() {
        return bad_request("This account is disabled.");
    }
    if target.permissions(&ctx.db).await?.super_admin {
        return access::forbidden("Super admins cannot be impersonated.");
    }
    let settings = app_settings::Model::current(&ctx).await?;
    let expires_in_seconds = settings.impersonation_minutes() * 60;
    let jwt = ctx.config.get_jwt_config()?;
    let mut claims = Map::new();
    claims.insert(IMPERSONATOR_CLAIM.into(), json!(admin.pid.to_string()));
    let token = target.generate_jwt_with(&jwt.secret, expires_in_seconds, claims)?;
    client
        .audit(
            &ctx,
            Some(&admin.email),
            "auth.impersonation_started",
            Some(&target.email),
            None,
        )
        .await?;
    let roles = target.roles(&ctx.db).await?;
    format::json(ImpersonationResponse {
        access_token: token,
        user: UserInfo::new(&target, &roles),
        expires_in_seconds,
    })
}

/// Impersonation tokens are stateless and short-lived; the SPA just drops it.
#[debug_handler]
async fn stop_impersonation(auth: auth::JWT, State(_ctx): State<AppContext>) -> Result<Response> {
    tracing::info!(user = %auth.claims.pid, "impersonation stopped");
    format::json(json!({}))
}

#[debug_handler]
async fn current(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    let user = access::current_user(&ctx, &auth).await?;
    format::json(CurrentResponse::new(&user))
}

#[derive(Debug, Deserialize)]
pub struct ForgotParams {
    pub email: String,
}

#[derive(Debug, Deserialize)]
pub struct TokenPasswordParams {
    pub token: String,
    pub password: String,
}

/// A link into the SPA carrying a one-time token.
fn token_link(ctx: &AppContext, page: &str, token: &str) -> String {
    format!("{}/{page}?token={token}", ctx.config.server.full_url())
}

/// Always 200, whether or not the email exists, so it cannot be used to probe accounts.
#[debug_handler]
async fn forgot(
    State(ctx): State<AppContext>,
    Json(params): Json<ForgotParams>,
) -> Result<Response> {
    if let Ok(user) = users::Model::find_by_email(&ctx.db, params.email.trim()).await {
        if user.can_sign_in() && !user.invite_pending() && !user.reset_recently_sent() {
            let user = user
                .into_active_model()
                .set_forgot_password_sent(&ctx.db)
                .await?;
            let token = user.reset_token.clone().unwrap_or_default();
            Account::deliver_later(
                &ctx,
                Template::ResetPassword,
                &user.email,
                json!({
                    "name": user.shown_name(),
                    "link": token_link(&ctx, "reset-password", &token),
                    "valid_minutes": users::RESET_TOKEN_EXPIRATION_MIN,
                }),
            )
            .await?;
        }
    }
    format::json(json!({}))
}

/// Set a new password from a reset link; every session of the account ends.
#[debug_handler]
async fn reset(
    State(ctx): State<AppContext>,
    client: access::Client,
    Json(params): Json<TokenPasswordParams>,
) -> Result<Response> {
    let Ok(user) = users::Model::find_by_reset_token(&ctx.db, &params.token).await else {
        return bad_request("Tautan tidak valid atau sudah kedaluwarsa. Minta tautan baru.");
    };
    if params.password.chars().count() < MIN_PASSWORD_LENGTH {
        return bad_request("Kata sandi minimal 8 karakter.");
    }
    let user = user
        .into_active_model()
        .reset_password(&ctx.db, &params.password)
        .await?;
    sessions::Model::revoke_all_for_user(&ctx.db, user.id, None).await?;
    login_throttle::reset(&ctx, &login_throttle::login_key(&user.email)).await?;
    client
        .audit(&ctx, Some(&user.email), "auth.password_reset", None, None)
        .await?;
    format::json(json!({}))
}

/// Accept an invitation: set the first password.
#[debug_handler]
async fn accept_invite(
    State(ctx): State<AppContext>,
    client: access::Client,
    Json(params): Json<TokenPasswordParams>,
) -> Result<Response> {
    let Ok(user) = users::Model::find_by_invite_token(&ctx.db, &params.token).await else {
        return bad_request(
            "Undangan tidak valid atau sudah kedaluwarsa. Minta admin mengirim ulang.",
        );
    };
    if params.password.chars().count() < MIN_PASSWORD_LENGTH {
        return bad_request("Kata sandi minimal 8 karakter.");
    }
    let user = user
        .into_active_model()
        .reset_password(&ctx.db, &params.password)
        .await?;
    let user = user.into_active_model().verified(&ctx.db).await?;
    client
        .audit(&ctx, Some(&user.email), "auth.invite_accepted", None, None)
        .await?;
    format::json(json!({}))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("/api/internal/auth")
        .add("/login", post(login))
        .add("/forgot", post(forgot))
        .add("/reset", post(reset))
        .add("/accept-invite", post(accept_invite))
        .add("/mfa/verify", post(mfa_verify))
        .add("/refresh-token", post(refresh_token))
        .add("/logout", post(logout))
        .add("/change-password", post(change_password))
        .add("/mfa/status", get(mfa_status))
        .add("/mfa/enroll", post(mfa_enroll))
        .add("/mfa/enroll/confirm", post(mfa_enroll_confirm))
        .add("/mfa/disable", post(mfa_disable))
        .add("/sessions", get(list_sessions))
        .add("/revoke-session", post(revoke_session))
        .add("/revoke-sessions", post(revoke_other_sessions))
        .add("/impersonate", post(impersonate))
        .add("/stop-impersonation", post(stop_impersonation))
        .add("/current", get(current))
}
