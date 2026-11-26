use loco_rs::prelude::*;
use serde::Deserialize;

/// The `settings:` block of `config/<env>.yaml`: deployment concerns only.
/// Things an admin may change at runtime live in the database (`models::app_settings`).
#[derive(Debug, Clone, Deserialize)]
pub struct Settings {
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
