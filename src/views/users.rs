use serde::{Deserialize, Serialize};
use ts_rs::TS;

use super::roles::RoleRef;
use crate::models::{roles, users};

#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct UserResponse {
    pub id: String,
    pub name: String,
    pub display_name: Option<String>,
    pub email: String,
    pub is_active: bool,
    pub mfa_enabled: bool,
    pub roles: Vec<RoleRef>,
    pub created_at: String,
    /// When the user was archived (soft-deleted); `null` for live users.
    pub archived_at: Option<String>,
    /// Invited and has not set a password yet.
    pub invite_pending: bool,
}

impl UserResponse {
    #[must_use]
    pub fn new(user: &users::Model, roles: &[roles::Model]) -> Self {
        Self {
            id: user.pid.to_string(),
            name: user.name.clone(),
            display_name: user.display_name.clone(),
            email: user.email.clone(),
            is_active: user.is_active,
            mfa_enabled: user.mfa_enabled(),
            roles: roles.iter().map(RoleRef::from).collect(),
            created_at: user.created_at.to_rfc3339(),
            archived_at: user.deleted_at.map(|d| d.to_rfc3339()),
            invite_pending: user.invite_pending(),
        }
    }
}

/// `GET /api/internal/users`.
#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct UserList {
    pub data: Vec<UserResponse>,
    #[ts(type = "number")]
    pub total: u64,
}

/// `GET /api/internal/users/summary`.
#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct UserSummary {
    #[ts(type = "number")]
    pub total: u64,
    #[ts(type = "number")]
    pub active: u64,
    #[ts(type = "number")]
    pub archived: u64,
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct Created {
    pub id: String,
}

/// `GET /api/internal/users/{id}/roles` and the body of `PUT` on the same path.
#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct UserRoleIds {
    pub role_ids: Vec<String>,
}

/// `GET /api/internal/users/{id}/permissions` and `GET /api/internal/me/permissions`.
#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct PermissionSet {
    pub permissions: Vec<String>,
    pub is_super_admin: bool,
    pub roles: Vec<RoleRef>,
}

impl PermissionSet {
    #[must_use]
    pub fn new(permissions: &users::Permissions, roles: &[roles::Model]) -> Self {
        Self {
            permissions: permissions.keys(),
            is_super_admin: permissions.super_admin,
            roles: roles.iter().map(RoleRef::from).collect(),
        }
    }
}
