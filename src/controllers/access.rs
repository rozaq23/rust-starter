//! Per-request access checks shared by the controllers (Loco's answer to a Rails
//! `before_action`): resolve the signed-in user from the JWT, then check a permission.

use axum::http::{HeaderMap, StatusCode};
use loco_rs::{auth::jwt::UserClaims, controller::ErrorDetail, prelude::*};

use crate::models::{app_settings, audit_logs, sessions, users};

/// Claim holding the session (refresh token) an access token belongs to.
pub const SESSION_CLAIM: &str = "sid";
/// Claim holding the pid of the admin who is impersonating.
pub const IMPERSONATOR_CLAIM: &str = "imp";

/// 403 with the framework's error body.
pub fn forbidden<T>(message: &str) -> Result<T> {
    Err(Error::CustomError(
        StatusCode::FORBIDDEN,
        ErrorDetail::new("forbidden", message),
    ))
}

/// 401 that keeps its message (`unauthorized()` replaces it with a generic text).
pub fn unauthenticated<T>(message: &str) -> Result<T> {
    Err(Error::CustomError(
        StatusCode::UNAUTHORIZED,
        ErrorDetail::new("unauthorized", message),
    ))
}

/// 429 for a locked sign-in (see `models::login_throttle`).
pub fn too_many_attempts<T>(seconds: u64) -> Result<T> {
    let minutes = seconds.div_ceil(60).max(1);
    Err(Error::CustomError(
        StatusCode::TOO_MANY_REQUESTS,
        ErrorDetail::new(
            "too_many_attempts",
            format!("Terlalu banyak percobaan gagal. Coba lagi dalam {minutes} menit."),
        ),
    ))
}

fn claim<'a>(claims: &'a UserClaims, name: &str) -> Option<&'a str> {
    claims.claims.get(name).and_then(serde_json::Value::as_str)
}

/// Session pid of an access token (none for impersonation tokens).
#[must_use]
pub fn session_pid(claims: &UserClaims) -> Option<Uuid> {
    claim(claims, SESSION_CLAIM).and_then(|s| Uuid::parse_str(s).ok())
}

#[must_use]
pub fn is_impersonating(claims: &UserClaims) -> bool {
    claim(claims, IMPERSONATOR_CLAIM).is_some()
}

/// The signed-in user. 401 when the account is gone or disabled, or its session was revoked.
pub async fn current_user(ctx: &AppContext, auth: &auth::JWT) -> Result<users::Model> {
    let Ok(user) = users::Model::find_by_pid(&ctx.db, &auth.claims.pid).await else {
        return unauthorized("unknown user");
    };
    if !user.can_sign_in() {
        return unauthorized("account disabled");
    }
    if let Some(pid) = session_pid(&auth.claims) {
        let live = sessions::Model::find_by_pid(&ctx.db, &pid)
            .await
            .is_ok_and(|s| s.is_live() && s.user_id == user.id);
        if !live {
            return unauthorized("session ended");
        }
    }
    Ok(user)
}

/// The signed-in user, provided they hold `permission`; 403 otherwise.
pub async fn authorize(
    ctx: &AppContext,
    auth: &auth::JWT,
    permission: &str,
) -> Result<users::Model> {
    let user = current_user(ctx, auth).await?;
    let permissions = user.permissions(&ctx.db).await?;
    ensure_2fa(ctx, auth, &user, &permissions).await?;
    if permissions.can(permission) {
        Ok(user)
    } else {
        forbidden("You do not have permission to do this.")
    }
}

/// When the 2FA policy (`security.require_2fa` setting) covers this user and they have not
/// turned 2FA on, refuse with `mfa_required`; the SPA then sends them to the security page.
/// Endpoints needed to turn it on only use `current_user`, so they stay reachable.
pub async fn ensure_2fa(
    ctx: &AppContext,
    auth: &auth::JWT,
    user: &users::Model,
    permissions: &users::Permissions,
) -> Result<()> {
    if user.mfa_enabled() || is_impersonating(&auth.claims) {
        return Ok(());
    }
    if app_settings::Model::current(ctx)
        .await?
        .requires_2fa(permissions.super_admin)
    {
        return Err(Error::CustomError(
            StatusCode::FORBIDDEN,
            ErrorDetail::new(
                "mfa_required",
                "Aktifkan verifikasi dua langkah di halaman Keamanan terlebih dahulu.",
            ),
        ));
    }
    Ok(())
}

/// Client address and browser, for the sessions list (display only: headers can be spoofed).
#[must_use]
pub fn client_info(headers: &HeaderMap) -> (Option<String>, Option<String>) {
    let header = |name: &str| {
        headers
            .get(name)
            .and_then(|v| v.to_str().ok())
            .map(str::to_string)
    };
    let ip = header("x-forwarded-for")
        .and_then(|v| v.split(',').next().map(|s| s.trim().to_string()))
        .or_else(|| header("x-real-ip"));
    (ip, header("user-agent"))
}

/// Where a request comes from; extract it in a handler that writes to the audit log.
pub struct Client {
    pub ip: Option<String>,
    pub user_agent: Option<String>,
}

impl<S: Send + Sync> axum::extract::FromRequestParts<S> for Client {
    type Rejection = std::convert::Infallible;

    async fn from_request_parts(
        parts: &mut axum::http::request::Parts,
        _state: &S,
    ) -> std::result::Result<Self, Self::Rejection> {
        Ok(Self::from_headers(&parts.headers))
    }
}

impl Client {
    #[must_use]
    pub fn from_headers(headers: &HeaderMap) -> Self {
        let (ip, user_agent) = client_info(headers);
        Self { ip, user_agent }
    }

    /// Record an audit log entry made from this client.
    ///
    /// # Errors
    /// Database failure.
    pub async fn audit(
        &self,
        ctx: &AppContext,
        actor: Option<&str>,
        action: &'static str,
        target: Option<&str>,
        details: Option<serde_json::Value>,
    ) -> Result<()> {
        audit_logs::Entry {
            actor,
            action,
            target,
            details,
            ip_address: self.ip.clone(),
            user_agent: self.user_agent.clone(),
        }
        .save(&ctx.db)
        .await?;
        Ok(())
    }
}
