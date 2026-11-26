use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::models::roles;

#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct RoleResponse {
    pub id: String,
    pub key: String,
    pub name: String,
    pub description: Option<String>,
    pub group_name: Option<String>,
    pub is_active: bool,
    pub is_system: bool,
    pub is_locked: bool,
    pub permission_keys: Vec<String>,
}

impl From<&roles::Model> for RoleResponse {
    fn from(role: &roles::Model) -> Self {
        Self {
            id: role.pid.to_string(),
            key: role.key.clone(),
            name: role.name.clone(),
            description: role.description.clone(),
            group_name: role.group_name.clone(),
            is_active: role.is_active,
            is_system: role.is_system,
            is_locked: role.is_locked(),
            permission_keys: role.permission_keys(),
        }
    }
}

/// A role as embedded in other responses.
#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct RoleRef {
    pub id: String,
    pub key: String,
    pub name: String,
    pub group_name: Option<String>,
}

impl From<&roles::Model> for RoleRef {
    fn from(role: &roles::Model) -> Self {
        Self {
            id: role.pid.to_string(),
            key: role.key.clone(),
            name: role.name.clone(),
            group_name: role.group_name.clone(),
        }
    }
}
