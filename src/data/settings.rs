use loco_rs::prelude::*;
use serde::Deserialize;

/// The `settings:` block of `config/<env>.yaml`.
#[derive(Debug, Clone, Deserialize)]
pub struct Settings {
    /// Issuer shown in authenticator apps.
    pub app_name: String,
    /// Lifetime of a login session (the refresh-token cookie).
    pub refresh_token_days: i64,
    /// Lifetime of an impersonation access token.
    pub impersonation_minutes: u64,
    /// Mark the refresh cookie `Secure` (HTTPS only).
    pub secure_cookies: bool,
}

impl Settings {
    /// # Errors
    /// When `settings:` is missing from the config or does not match this shape.
    pub fn from_context(ctx: &AppContext) -> Result<Self> {
        let raw = ctx
            .config
            .settings
            .clone()
            .ok_or_else(|| Error::string("missing `settings:` in config"))?;
        Ok(serde_json::from_value(raw)?)
    }
}
