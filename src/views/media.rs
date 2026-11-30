use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::models::{media_folders, medias};

#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct MediaResponse {
    pub id: String,
    pub name: String,
    /// Folder path, `/` = top level.
    pub folder: String,
    /// `folder` + `name`: how the file manager addresses it.
    pub path: String,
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
            url: format!("/files/{}", m.pid),
            is_image: m.is_image(),
            id: m.pid.to_string(),
            path: media_folders::join(&m.folder, &m.name),
            folder: m.folder,
            name: m.name,
            content_type: m.content_type,
            size_bytes: m.size_bytes,
            driver: m.driver,
            uploaded_by: m.uploaded_by,
            created_at: m.created_at.to_rfc3339(),
        }
    }
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct MediaFolderResponse {
    pub path: String,
    pub created_at: String,
}

impl From<media_folders::Model> for MediaFolderResponse {
    fn from(f: media_folders::Model) -> Self {
        Self {
            path: f.path,
            created_at: f.created_at.to_rfc3339(),
        }
    }
}

/// The whole library for the file manager.
#[derive(Debug, Serialize, Deserialize, TS)]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct MediaTree {
    pub folders: Vec<MediaFolderResponse>,
    pub files: Vec<MediaResponse>,
}

/// Where a renamed file or folder now lives.
#[derive(Debug, Serialize, Deserialize, TS)]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct MediaPath {
    pub path: String,
}
