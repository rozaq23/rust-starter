use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::models::notifications;

#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct NotificationItem {
    pub id: String,
    pub title: String,
    pub body: Option<String>,
    /// A route in the SPA to open.
    pub url: Option<String>,
    pub read: bool,
    pub created_at: String,
}

impl From<&notifications::Model> for NotificationItem {
    fn from(n: &notifications::Model) -> Self {
        Self {
            id: n.pid.to_string(),
            title: n.title.clone(),
            body: n.body.clone(),
            url: n.url.clone(),
            read: n.read_at.is_some(),
            created_at: n.created_at.to_rfc3339(),
        }
    }
}

/// `GET /api/internal/notifications`: the bell.
#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct NotificationFeed {
    pub items: Vec<NotificationItem>,
    #[ts(type = "number")]
    pub unread: u64,
}

/// One channel's result of the settings "send test" button.
#[derive(Debug, Serialize, Deserialize, TS)]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct ChannelResult {
    pub channel: String,
    pub ok: bool,
    pub message: String,
}
