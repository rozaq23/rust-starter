use serde::{Deserialize, Serialize};
use serde_json::Value;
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
    /// `text` | `number` | `bool` | `select`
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
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct SettingGroup {
    pub key: String,
    pub label: String,
    pub fields: Vec<SettingField>,
}

/// `GET /api/settings`.
#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct SettingsPage {
    pub groups: Vec<SettingGroup>,
}

impl SettingsPage {
    #[must_use]
    pub fn new(values: &Values) -> Self {
        let field = |d: &crate::models::app_settings::Definition| {
            let (kind, options, min, max, max_length) = match d.kind {
                Kind::Text { max_len } => ("text", vec![], None, None, Some(max_len)),
                Kind::Number { min, max } => ("number", vec![], Some(min), Some(max), None),
                Kind::Bool => ("bool", vec![], None, None, None),
                Kind::Select(opts) => (
                    "select",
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
                value: values.get(&d.id()),
                default_value: d.default.to_json(),
            }
        };
        Self {
            groups: GROUPS
                .iter()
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

/// `GET /api/settings/public` — what the login page and every screen may know.
#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct PublicSettings {
    pub app_name: String,
    pub timezone: String,
    pub date_format: String,
}

impl From<&Values> for PublicSettings {
    fn from(values: &Values) -> Self {
        Self {
            app_name: values.app_name(),
            timezone: values.timezone(),
            date_format: values.date_format(),
        }
    }
}
