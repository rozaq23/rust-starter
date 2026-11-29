//! Per-request access checks shared by the controllers (Loco's answer to a Rails
//! `before_action`): resolve the signed-in user from the JWT, then check a permission.

use axum::http::{HeaderMap, StatusCode};
use loco_rs::{auth::jwt::UserClaims, controller::ErrorDetail, prelude::*};

use crate::models::{api_keys, app_settings, audit_logs, sessions, users};

/// Claim holding the session (refresh token) an access token belongs to.
pub const SESSION_CLAIM: &str = "sid";
/// Claim holding the pid of the admin who is impersonating.
pub const IMPERSONATOR_CLAIM: &str = "imp";
/// Claim holding the pid of the API key a request was made with.
pub const API_KEY_CLAIM: &str = "key";
/// Lifetime of the access token minted for one API-key request.
const API_KEY_TOKEN_SECONDS: u64 = 60;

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

/// The API key behind a request, when it was made with one.
#[must_use]
pub fn api_key_pid(claims: &UserClaims) -> Option<Uuid> {
    claim(claims, API_KEY_CLAIM).and_then(|s| Uuid::parse_str(s).ok())
}

/// The signed-in user. 401 when the account is gone or disabled, or its session was revoked;
/// 403 for a token minted from an API key (those only work on `/api/v1`, see `api_client`).
pub async fn current_user(ctx: &AppContext, auth: &auth::JWT) -> Result<users::Model> {
    if api_key_pid(&auth.claims).is_some() {
        return forbidden("API keys only work on /api/v1.");
    }
    token_owner(ctx, auth).await
}

/// Whoever the token belongs to, signed in or calling with an API key.
async fn token_owner(ctx: &AppContext, auth: &auth::JWT) -> Result<users::Model> {
    let Ok(user) = users::Model::find_by_pid(&ctx.db, &auth.claims.pid).await else {
        return unauthorized("unknown user");
    };
    if !user.can_sign_in() {
        return unauthorized("account disabled");
    }
    if let Some(pid) = api_key_pid(&auth.claims) {
        // Deleted or expired since the token was minted (at most a minute ago).
        let live = api_keys::Model::find_by_pid(&ctx.db, &pid)
            .await
            .is_ok_and(|k| !k.is_expired() && k.user_id == user.id);
        if !live {
            return unauthorized("api key revoked");
        }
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

/// What a request may do: the signed-in user's permissions.
pub struct Grants {
    permissions: users::Permissions,
}

impl Grants {
    #[must_use]
    pub fn can(&self, permission: &str) -> bool {
        self.permissions.can(permission)
    }

    /// 403 unless the request may use `permission`.
    pub fn require(&self, permission: &str) -> Result<()> {
        if !self.can(permission) {
            return forbidden("You do not have permission to do this.");
        }
        Ok(())
    }
}

/// The signed-in user and what the request may do, for an endpoint whose permission depends on
/// its input (settings: one permission per settings page). Otherwise use `authorize`.
pub async fn grants(ctx: &AppContext, auth: &auth::JWT) -> Result<(users::Model, Grants)> {
    let user = current_user(ctx, auth).await?;
    let permissions = user.permissions(&ctx.db).await?;
    ensure_2fa(ctx, auth, &user, &permissions).await?;
    Ok((user, Grants { permissions }))
}

/// For `/api/v1` endpoints: the API key behind the request and its owner, provided the key
/// carries `scope` and its owner still holds both the permission behind that scope and the
/// right to keep API keys (`core.settings.api_keys.manage`), so taking either away from
/// someone cuts off their integrations at once. The 2FA policy guards interactive sign-in
/// and does not apply here: a key is its own revocable credential.
pub async fn api_client(
    ctx: &AppContext,
    auth: &auth::JWT,
    scope: &str,
) -> Result<(users::Model, api_keys::Model)> {
    let Some(pid) = api_key_pid(&auth.claims) else {
        return unauthenticated("Use an API key.");
    };
    let owner = token_owner(ctx, auth).await?;
    let key = api_keys::Model::find_by_pid(&ctx.db, &pid).await?;
    if !key.scopes().iter().any(|s| s == scope) {
        return forbidden(&format!("This API key lacks the `{scope}` scope."));
    }
    let held = owner.permissions(&ctx.db).await?;
    let permission = api_keys::scope_permission(scope).unwrap_or_default();
    if !held.can(permission) || !held.can("core.settings.api_keys.manage") {
        return forbidden("The owner of this API key may no longer do this.");
    }
    Ok((owner, key))
}

/// The signed-in user, provided they hold `permission`; 403 otherwise.
pub async fn authorize(
    ctx: &AppContext,
    auth: &auth::JWT,
    permission: &str,
) -> Result<users::Model> {
    let (user, grants) = grants(ctx, auth).await?;
    grants.require(permission)?;
    Ok(user)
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

fn json_error(status: StatusCode, error: &str, description: &str) -> axum::response::Response {
    use axum::response::IntoResponse;
    (
        status,
        axum::Json(serde_json::json!({ "error": error, "description": description })),
    )
        .into_response()
}

/// Middleware, the wall between the two API surfaces: API keys work on `/api/v1` and
/// nowhere else, and `/api/v1` takes nothing but API keys. There,
/// `Authorization: Bearer sk_…` becomes a one-minute access token for the key's owner
/// carrying the key's id, so handlers keep using `auth::JWT`.
pub async fn api_key_auth(
    axum::extract::State(ctx): axum::extract::State<AppContext>,
    mut request: axum::extract::Request,
    next: axum::middleware::Next,
) -> axum::response::Response {
    let presented = request
        .headers()
        .get(axum::http::header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Bearer "))
        .filter(|token| token.starts_with(api_keys::KEY_PREFIX))
        .map(str::to_string);
    let public = request.uri().path().starts_with("/api/v1/");
    let presented = match (presented, public) {
        (Some(presented), true) => presented,
        (None, false) => return next.run(request).await,
        (Some(_), false) => {
            return json_error(
                StatusCode::FORBIDDEN,
                "forbidden",
                "API keys only work on /api/v1.",
            )
        }
        (None, true) => {
            return json_error(
                StatusCode::UNAUTHORIZED,
                "unauthorized",
                "Use an API key: Authorization: Bearer sk_...",
            )
        }
    };
    let found = match api_keys::Model::authenticate(&ctx.db, &presented).await {
        Ok(Some(found)) => found,
        Ok(None) => {
            return json_error(
                StatusCode::UNAUTHORIZED,
                "unauthorized",
                "Invalid or expired API key.",
            )
        }
        Err(err) => {
            tracing::error!(error = %err, "api key lookup failed");
            return json_error(
                StatusCode::INTERNAL_SERVER_ERROR,
                "internal_server_error",
                "Internal Server Error",
            );
        }
    };
    let (key, owner) = found;
    let token = ctx.config.get_jwt_config().ok().and_then(|jwt| {
        let mut claims = serde_json::Map::new();
        claims.insert(API_KEY_CLAIM.into(), serde_json::json!(key.pid.to_string()));
        owner
            .generate_jwt_with(&jwt.secret, API_KEY_TOKEN_SECONDS, claims)
            .ok()
    });
    let Some(header) =
        token.and_then(|t| axum::http::HeaderValue::from_str(&format!("Bearer {t}")).ok())
    else {
        return json_error(
            StatusCode::INTERNAL_SERVER_ERROR,
            "internal_server_error",
            "Internal Server Error",
        );
    };
    request
        .headers_mut()
        .insert(axum::http::header::AUTHORIZATION, header);
    next.run(request).await
}
