use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::models::{_entities::users, roles, sessions};

/// The signed-in user as the SPA stores it.
#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct UserInfo {
    pub id: String,
    pub email: String,
    pub name: String,
    /// Key of the user's first role (display only).
    pub role: Option<String>,
}

impl UserInfo {
    #[must_use]
    pub fn new(user: &users::Model, roles: &[roles::Model]) -> Self {
        Self {
            id: user.pid.to_string(),
            email: user.email.clone(),
            name: user.shown_name().to_string(),
            role: roles.first().map(|r| r.key.clone()),
        }
    }
}

/// `POST /api/internal/auth/login` and `POST /api/internal/auth/mfa/verify`.
/// With 2FA on, login answers `mfaRequired` + `mfaToken` and no session yet.
#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct LoginResponse {
    pub mfa_required: bool,
    pub mfa_token: Option<String>,
    pub access_token: Option<String>,
    pub user: Option<UserInfo>,
}

/// `POST /api/internal/auth/refresh-token`.
#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct TokenResponse {
    pub access_token: String,
    pub user: UserInfo,
}

/// `POST /api/internal/auth/impersonate`.
#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct ImpersonationResponse {
    pub access_token: String,
    pub user: UserInfo,
    #[ts(type = "number")]
    pub expires_in_seconds: u64,
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct MfaStatus {
    pub enabled: bool,
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct MfaEnrollment {
    pub secret: String,
    pub otpauth_uri: String,
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct RecoveryCodes {
    pub recovery_codes: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct SessionItem {
    pub id: String,
    pub ip_address: Option<String>,
    pub user_agent: Option<String>,
    pub last_seen_at: String,
    pub is_current: bool,
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct SessionList {
    pub sessions: Vec<SessionItem>,
}

impl SessionList {
    #[must_use]
    pub fn new(sessions: &[sessions::Model], current: Option<uuid::Uuid>) -> Self {
        Self {
            sessions: sessions
                .iter()
                .map(|s| SessionItem {
                    id: s.pid.to_string(),
                    ip_address: s.ip_address.clone(),
                    user_agent: s.user_agent.clone(),
                    last_seen_at: s.last_seen_at.to_rfc3339(),
                    is_current: Some(s.pid) == current,
                })
                .collect(),
        }
    }
}

/// `GET /api/internal/auth/current`.
#[derive(Debug, Deserialize, Serialize)]
pub struct CurrentResponse {
    pub pid: String,
    pub name: String,
    pub email: String,
}

impl CurrentResponse {
    #[must_use]
    pub fn new(user: &users::Model) -> Self {
        Self {
            pid: user.pid.to_string(),
            name: user.name.clone(),
            email: user.email.clone(),
        }
    }
}
