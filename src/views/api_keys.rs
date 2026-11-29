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
    /// What the key may do on `/api/v1` (see `GET /api/internal/api-keys/scopes`). Empty for
    /// a key whose old permissions had no public scope: it can do nothing and should be revoked.
    pub scopes: Vec<String>,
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
            scopes: k.scopes(),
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

/// `GET /api/internal/api-keys/scopes`: one scope a key can carry.
#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct ApiScope {
    pub scope: String,
    pub description: String,
    /// Whether the signed-in user holds the permission behind it, so may put it on a key.
    pub allowed: bool,
}
