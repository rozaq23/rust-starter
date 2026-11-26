//! Brute-force protection for sign-in: wrong passwords and 2FA codes are counted per
//! account in `ctx.cache` (in-memory in development, Redis in production); reaching
//! `security.max_login_attempts` locks that account's sign-in for
//! `security.lockout_minutes`.
//!
//! Counted per account (email / user), not per IP: the client IP comes from
//! `X-Forwarded-For`, which a client can forge.
// ponytail: per-account only; add a per-IP counter once the `remote_ip` middleware is
// configured with trusted proxies, to also slow credential stuffing across accounts.
// The read-modify-write below is not atomic, so parallel requests may each get one extra try.

use std::time::Duration;

use chrono::Utc;
use loco_rs::prelude::*;
use serde::{Deserialize, Serialize};

use super::app_settings;

#[derive(Debug, Default, Serialize, Deserialize)]
struct Attempts {
    failures: u32,
    /// Unix seconds until which sign-in is refused.
    locked_until: Option<i64>,
}

/// Cache key for password attempts on an email.
#[must_use]
pub fn login_key(email: &str) -> String {
    format!("throttle:login:{}", email.trim().to_lowercase())
}

/// Cache key for 2FA code attempts of a user.
#[must_use]
pub fn mfa_key(user_pid: &str) -> String {
    format!("throttle:mfa:{user_pid}")
}

fn cache_err(e: impl std::error::Error + Send + Sync + 'static) -> ModelError {
    ModelError::Any(Box::new(e))
}

async fn load(ctx: &AppContext, key: &str) -> ModelResult<Attempts> {
    Ok(ctx
        .cache
        .get::<Attempts>(key)
        .await
        .map_err(cache_err)?
        .unwrap_or_default())
}

/// Seconds the key stays locked, or `None` when sign-in may proceed.
///
/// # Errors
/// Cache error.
pub async fn locked_for(ctx: &AppContext, key: &str) -> ModelResult<Option<u64>> {
    let now = Utc::now().timestamp();
    Ok(load(ctx, key)
        .await?
        .locked_until
        .filter(|until| *until > now)
        .and_then(|until| u64::try_from(until - now).ok()))
}

/// Count one failure; returns the lock length in seconds when this one locked the key.
///
/// # Errors
/// Cache or DB (settings) error.
pub async fn record_failure(ctx: &AppContext, key: &str) -> ModelResult<Option<u64>> {
    let settings = app_settings::Model::current(ctx).await?;
    let lock = settings.lockout_minutes() * 60;
    let mut attempts = load(ctx, key).await?;
    attempts.failures += 1;
    let locked = attempts.failures >= settings.max_login_attempts();
    if locked {
        attempts.failures = 0;
        attempts.locked_until = Some(Utc::now().timestamp() + i64::try_from(lock).unwrap_or(0));
    }
    // The entry expires with the lock window: a quiet account starts from zero again.
    ctx.cache
        .insert_with_expiry(key, &attempts, Duration::from_secs(lock))
        .await
        .map_err(cache_err)?;
    Ok(locked.then_some(lock))
}

/// Forget the failures after a successful sign-in.
///
/// # Errors
/// Cache error.
pub async fn reset(ctx: &AppContext, key: &str) -> ModelResult<()> {
    ctx.cache.remove(key).await.map_err(cache_err)
}
