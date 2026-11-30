use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::models::announcements;

#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct AnnouncementResponse {
    pub id: String,
    pub title: String,
    pub body: Option<String>,
    /// `info` | `warning` | `danger`
    pub level: String,
    /// `dialog` | `pinned` | `list`
    pub display: String,
    /// Role public ids; empty = everyone.
    pub role_ids: Vec<String>,
    pub starts_at: Option<String>,
    pub ends_at: Option<String>,
    pub created_by: Option<String>,
    pub updated_at: String,
    /// Media file shown in the dialog: its public id, and `image` or `video`.
    pub media_id: Option<String>,
    pub media_kind: Option<String>,
    /// Where to load that file.
    pub media_url: Option<String>,
    /// YouTube video shown in the dialog.
    pub youtube_id: Option<String>,
}

impl From<&announcements::Model> for AnnouncementResponse {
    fn from(a: &announcements::Model) -> Self {
        Self {
            id: a.pid.to_string(),
            title: a.title.clone(),
            body: a.body.clone(),
            level: a.level.clone(),
            display: a.display.clone(),
            role_ids: a.role_pids(),
            starts_at: a.starts_at.map(|d| d.to_rfc3339()),
            ends_at: a.ends_at.map(|d| d.to_rfc3339()),
            created_by: a.created_by.clone(),
            updated_at: a.updated_at.to_rfc3339(),
            media_id: a.media_id.clone(),
            media_kind: a.media_kind.clone(),
            media_url: a.media_id.as_ref().map(|id| format!("/files/{id}")),
            youtube_id: a.youtube_id.clone(),
        }
    }
}

/// `GET /api/internal/announcements/active` item: an announcement plus whether the user has read it.
#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct ActiveAnnouncement {
    #[serde(flatten)]
    pub announcement: AnnouncementResponse,
    pub is_read: bool,
}
