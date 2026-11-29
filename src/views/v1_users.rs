//! Responses of `/api/v1/users`. Part of the public API: fields are only ever added, never
//! renamed or removed (that would be `/api/v2`). Not exported to the SPA.

use serde::Serialize;

use crate::models::{roles, users};

#[derive(Debug, Serialize)]
pub struct Role {
    pub key: String,
    pub name: String,
}

/// A user as other systems see it. The three flags combine (an invited user can be
/// deactivated, an archived one inactive), so they are not folded into one status.
#[derive(Debug, Serialize)]
pub struct User {
    pub id: String,
    pub name: String,
    pub display_name: Option<String>,
    pub email: String,
    pub active: bool,
    pub archived: bool,
    pub invite_pending: bool,
    pub roles: Vec<Role>,
    pub created_at: String,
    /// Moves on every change visible here, including role assignments and role renames.
    pub updated_at: String,
}

impl User {
    #[must_use]
    pub fn new(user: &users::Model, roles: &[roles::Model]) -> Self {
        Self {
            id: user.pid.to_string(),
            name: user.name.clone(),
            display_name: user.display_name.clone(),
            email: user.email.clone(),
            active: user.is_active,
            archived: user.is_archived(),
            invite_pending: user.invite_pending(),
            roles: roles
                .iter()
                .map(|r| Role {
                    key: r.key.clone(),
                    name: r.name.clone(),
                })
                .collect(),
            created_at: user.created_at.to_rfc3339(),
            updated_at: user.updated_at.to_rfc3339(),
        }
    }
}

#[derive(Debug, Serialize)]
pub struct UserList {
    pub data: Vec<User>,
    pub page: u64,
    pub per_page: u64,
    pub total: u64,
}
