use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::models::api_keys;

#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct ApiKeyResponse {
    pub id: String,
    pub name: String,
    /// The start of the key (`sk_abcd1234_…`), to tell keys apart.
    pub hint: String,
    pub permission_keys: Vec<String>,
    pub expires_at: Option<String>,
    pub expired: bool,
    pub last_used_at: Option<String>,
    pub created_at: String,
}

impl From<&api_keys::Model> for ApiKeyResponse {
    fn from(k: &api_keys::Model) -> Self {
        Self {
            id: k.pid.to_string(),
            name: k.name.clone(),
            hint: format!("{}{}_…", api_keys::KEY_PREFIX, k.prefix),
            permission_keys: k.permissions(),
            expires_at: k.expires_at.map(|d| d.to_rfc3339()),
            expired: k.is_expired(),
            last_used_at: k.last_used_at.map(|d| d.to_rfc3339()),
            created_at: k.created_at.to_rfc3339(),
        }
    }
}

/// `POST /api/internal/api-keys`: the only time the full key is shown.
#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct CreatedApiKey {
    pub api_key: ApiKeyResponse,
    pub secret: String,
}
