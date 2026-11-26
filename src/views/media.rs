use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::models::medias;

#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct MediaResponse {
    pub id: String,
    pub name: String,
    pub content_type: String,
    #[ts(type = "number")]
    pub size_bytes: i64,
    pub is_image: bool,
    /// Public link to the file (`?download=1` to save it).
    pub url: String,
    /// `local` or `s3`.
    pub driver: String,
    pub uploaded_by: Option<String>,
    pub created_at: String,
}

impl From<medias::Model> for MediaResponse {
    fn from(m: medias::Model) -> Self {
        Self {
            url: format!("/api/media/{}/file", m.pid),
            is_image: m.is_image(),
            id: m.pid.to_string(),
            name: m.name,
            content_type: m.content_type,
            size_bytes: m.size_bytes,
            driver: m.driver,
            uploaded_by: m.uploaded_by,
            created_at: m.created_at.to_rfc3339(),
        }
    }
}
