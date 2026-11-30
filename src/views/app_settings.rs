use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use ts_rs::TS;

use crate::models::app_settings::{Kind, Values, CATALOG, GROUPS};

#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct SettingOption {
    pub value: String,
    pub label: String,
}

/// One setting, with what the form needs to render and validate it.
#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct SettingField {
    /// `group.key`
    pub id: String,
    pub label: String,
    pub description: String,
    /// `text` | `secret` | `number` | `bool` | `select` | `color` | `media` | `theme` (a gallery: colour theme or style)
    pub kind: String,
    pub options: Vec<SettingOption>,
    #[ts(type = "number | null")]
    pub min: Option<i64>,
    #[ts(type = "number | null")]
    pub max: Option<i64>,
    #[ts(type = "number | null")]
    pub max_length: Option<usize>,
    #[ts(type = "string | number | boolean")]
    pub value: Value,
    #[ts(type = "string | number | boolean")]
    pub default_value: Value,
    /// Secrets only: a value is stored (the value itself is never sent).
    pub is_set: bool,
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct SettingGroup {
    pub key: String,
    pub label: String,
    pub fields: Vec<SettingField>,
}

/// `GET /api/internal/settings`.
#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct SettingsPage {
    pub groups: Vec<SettingGroup>,
}

impl SettingsPage {
    /// The settings groups `readable` lets through (one permission per settings page).
    #[must_use]
    pub fn new(values: &Values, readable: impl Fn(&str) -> bool) -> Self {
        let field = |d: &crate::models::app_settings::Definition| {
            let is_secret = matches!(d.kind, Kind::Secret { .. });
            let (kind, options, min, max, max_length) = match d.kind {
                Kind::Text { max_len, .. } => ("text", vec![], None, None, Some(max_len)),
                Kind::Secret { max_len } => ("secret", vec![], None, None, Some(max_len)),
                Kind::Number { min, max } => ("number", vec![], Some(min), Some(max), None),
                Kind::Bool => ("bool", vec![], None, None, None),
                Kind::Color => ("color", vec![], None, None, None),
                Kind::Media => ("media", vec![], None, None, None),
                Kind::Select(opts) | Kind::Theme(opts) => (
                    if matches!(d.kind, Kind::Theme(_)) {
                        "theme"
                    } else {
                        "select"
                    },
                    opts.iter()
                        .map(|(value, label)| SettingOption {
                            value: (*value).to_string(),
                            label: (*label).to_string(),
                        })
                        .collect(),
                    None,
                    None,
                    None,
                ),
            };
            SettingField {
                id: d.id(),
                label: d.label.to_string(),
                description: d.description.to_string(),
                kind: kind.to_string(),
                options,
                min,
                max,
                max_length,
                // A secret never leaves the server.
                value: if is_secret {
                    json!("")
                } else {
                    values.get(&d.id())
                },
                default_value: d.default.to_json(),
                is_set: is_secret && values.get(&d.id()).as_str().is_some_and(|s| !s.is_empty()),
            }
        };
        Self {
            groups: GROUPS
                .iter()
                .filter(|(key, _)| readable(key))
                .map(|(key, label)| SettingGroup {
                    key: (*key).to_string(),
                    label: (*label).to_string(),
                    fields: CATALOG
                        .iter()
                        .filter(|d| d.group == *key)
                        .map(field)
                        .collect(),
                })
                .collect(),
        }
    }
}

/// `GET /api/internal/settings/public` — what the login page and every screen may know.
#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct PublicSettings {
    pub app_name: String,
    pub timezone: String,
    pub date_format: String,
    /// Colour theme preset key (`data-theme`).
    pub theme: String,
    /// Style preset key (`data-style`).
    pub style: String,
    pub logo_url: Option<String>,
    pub favicon_url: Option<String>,
    /// `#rrggbb`; `null` keeps the theme colour.
    pub primary_color: Option<String>,
}

impl From<&Values> for PublicSettings {
    fn from(values: &Values) -> Self {
        Self {
            app_name: values.app_name(),
            timezone: values.timezone(),
            date_format: values.date_format(),
            theme: values.theme(),
            style: values.style(),
            logo_url: values.media_url("general.logo"),
            favicon_url: values.media_url("general.favicon"),
            primary_color: values.primary_color(),
        }
    }
}

/// Where Media files live (`/api/internal/settings/storage/usage`).
#[derive(Debug, Serialize, Deserialize, TS)]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct StorageUsage {
    #[ts(type = "number")]
    pub local: u64,
    #[ts(type = "number")]
    pub s3: u64,
    /// Where new uploads go: `local` or `s3`.
    pub active: String,
}
