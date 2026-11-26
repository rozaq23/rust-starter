use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::models::{roles, users};

/// One sidebar entry. `permission` gates it.
struct MenuEntry {
    key: &'static str,
    label: &'static str,
    route: &'static str,
    icon: &'static str,
    permission: &'static str,
}

/// The sidebar, as `(section key, label, entries)`. Add a section/entry here when you add a page.
const MENU: &[(&str, &str, &[MenuEntry])] = &[(
    "core",
    "Pengaturan",
    &[
        MenuEntry {
            key: "core.users",
            label: "Pengguna",
            route: "/core/users",
            icon: "users",
            permission: "iam.user.read",
        },
        MenuEntry {
            key: "core.roles",
            label: "Role",
            route: "/core/roles",
            icon: "shield",
            permission: "iam.role.read",
        },
        MenuEntry {
            key: "core.permissions",
            label: "Permission",
            route: "/core/permissions",
            icon: "key",
            permission: "iam.permission.read",
        },
        MenuEntry {
            key: "core.settings",
            label: "Pengaturan Sistem",
            route: "/core/settings",
            icon: "settings",
            permission: "core.setting.read",
        },
    ],
)];

#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct MenuItem {
    pub key: String,
    pub label: String,
    pub route: String,
    pub icon: String,
    pub group_label: Option<String>,
    /// Permission required to see the item (only filled in the catalog).
    pub required_permission: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct MenuSection {
    pub key: String,
    pub label: String,
    pub items: Vec<MenuItem>,
}

/// `GET /api/me/menu` (filtered) and `GET /api/menu-catalog` (everything).
#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct Menu {
    pub sections: Vec<MenuSection>,
}

impl Menu {
    /// The menu a user may see; `None` builds the full catalog.
    #[must_use]
    pub fn new(permissions: Option<&users::Permissions>) -> Self {
        let sections = MENU
            .iter()
            .map(|(key, label, entries)| MenuSection {
                key: (*key).to_string(),
                label: (*label).to_string(),
                items: entries
                    .iter()
                    .filter(|e| permissions.is_none_or(|p| p.can(e.permission)))
                    .map(|e| MenuItem {
                        key: e.key.to_string(),
                        label: e.label.to_string(),
                        route: e.route.to_string(),
                        icon: e.icon.to_string(),
                        group_label: None,
                        required_permission: permissions
                            .is_none()
                            .then(|| e.permission.to_string()),
                    })
                    .collect::<Vec<_>>(),
            })
            .filter(|s| !s.items.is_empty())
            .collect();
        Self { sections }
    }
}

/// `GET /api/me/profile`.
#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct Profile {
    pub id: String,
    pub name: String,
    pub display_name: Option<String>,
    pub email: String,
    pub avatar_url: Option<String>,
    pub mfa_enabled: bool,
    /// The 2FA policy covers this user and 2FA is still off.
    pub mfa_setup_required: bool,
    pub roles: Vec<String>,
}

impl Profile {
    #[must_use]
    pub fn new(user: &users::Model, roles: &[roles::Model], mfa_setup_required: bool) -> Self {
        Self {
            id: user.pid.to_string(),
            name: user.name.clone(),
            display_name: user.display_name.clone(),
            email: user.email.clone(),
            avatar_url: user
                .avatar_key
                .as_ref()
                .map(|k| format!("/api/me/avatar/{k}")),
            mfa_enabled: user.mfa_enabled(),
            mfa_setup_required,
            roles: roles.iter().map(|r| r.name.clone()).collect(),
        }
    }
}

/// `GET /api/permissions` item.
#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct PermissionItem {
    pub key: String,
    pub description: String,
    pub feature_key: String,
}

impl PermissionItem {
    #[must_use]
    pub fn catalog() -> Vec<Self> {
        roles::PERMISSIONS
            .iter()
            .map(|(key, feature, description)| Self {
                key: (*key).to_string(),
                description: (*description).to_string(),
                feature_key: (*feature).to_string(),
            })
            .collect()
    }
}

/// `GET /api/features` item.
#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct Feature {
    pub key: String,
    pub label: String,
    pub category: String,
}

impl Feature {
    #[must_use]
    pub fn catalog() -> Vec<Self> {
        roles::FEATURES
            .iter()
            .map(|(key, label, category)| Self {
                key: (*key).to_string(),
                label: (*label).to_string(),
                category: (*category).to_string(),
            })
            .collect()
    }
}
