use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::models::{roles, users};

/// One sidebar entry. `group` puts it in a collapsible group ("Parent / Child" nests);
/// `permission` gates it (`None` = every signed-in user).
struct MenuEntry {
    key: &'static str,
    label: &'static str,
    route: &'static str,
    icon: &'static str,
    group: Option<&'static str>,
    permission: Option<&'static str>,
}

const fn entry(
    key: &'static str,
    label: &'static str,
    route: &'static str,
    icon: &'static str,
    group: Option<&'static str>,
    permission: Option<&'static str>,
) -> MenuEntry {
    MenuEntry {
        key,
        label,
        route,
        icon,
        group,
        permission,
    }
}

const IAM: Option<&str> = Some("Identity & Access");
const CONTENT: Option<&str> = Some("Konten");
/// System configuration and the tools that watch over it (API keys, audit log). The frontend
/// always puts this group last in a section.
const SETTINGS: Option<&str> = Some("Pengaturan");

/// The sidebar: `(section key, label, entries)`. Add an entry here when you add a page;
/// icons are keys of `ITEM_ICONS` in frontend/src/lib/menu-icons.ts.
const MENU: &[(&str, &str, &[MenuEntry])] = &[(
    "core",
    "Core System",
    &[
        entry(
            "core.dashboard",
            "Beranda",
            "/dashboard",
            "layout-dashboard",
            None,
            None,
        ),
        entry(
            "core.users",
            "Users",
            "/core/users",
            "users",
            IAM,
            Some("iam.user.read"),
        ),
        entry(
            "core.roles",
            "Roles",
            "/core/roles",
            "shield",
            IAM,
            Some("iam.role.read"),
        ),
        entry(
            "core.permissions",
            "Permission",
            "/core/permissions",
            "key",
            IAM,
            Some("iam.permission.read"),
        ),
        entry(
            "core.media",
            "Media",
            "/core/media",
            "images",
            CONTENT,
            Some("core.media.read"),
        ),
        entry(
            "core.announcements",
            "Pengumuman",
            "/core/announcements",
            "megaphone",
            CONTENT,
            Some("core.announcement.read"),
        ),
        entry(
            "core.settings.general",
            "Umum",
            "/core/settings/general",
            "sliders-horizontal",
            SETTINGS,
            Some("core.setting.read"),
        ),
        entry(
            "core.settings.security",
            "Keamanan",
            "/core/settings/security",
            "shield-check",
            SETTINGS,
            Some("core.setting.read"),
        ),
        entry(
            "core.settings.display",
            "Tampilan",
            "/core/settings/display",
            "swatch-book",
            SETTINGS,
            Some("core.setting.read"),
        ),
        entry(
            "core.settings.email",
            "Email",
            "/core/settings/email",
            "mail",
            SETTINGS,
            Some("core.setting.read"),
        ),
        entry(
            "core.settings.storage",
            "Penyimpanan",
            "/core/settings/storage",
            "hard-drive",
            SETTINGS,
            Some("core.setting.read"),
        ),
        entry(
            "core.settings.notifications",
            "Notifikasi",
            "/core/settings/notifications",
            "bell",
            SETTINGS,
            Some("core.setting.read"),
        ),
        entry(
            "core.api_keys",
            "API keys",
            "/core/api-keys",
            "key",
            SETTINGS,
            Some("core.apikey.manage"),
        ),
        entry(
            "core.audit_log",
            "Audit log",
            "/core/audit-log",
            "history",
            SETTINGS,
            Some("core.audit.read"),
        ),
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
                    .filter(|e| {
                        permissions.is_none_or(|p| e.permission.is_none_or(|key| p.can(key)))
                    })
                    .map(|e| MenuItem {
                        key: e.key.to_string(),
                        label: e.label.to_string(),
                        route: e.route.to_string(),
                        icon: e.icon.to_string(),
                        group_label: e.group.map(str::to_string),
                        required_permission: permissions
                            .is_none()
                            .then(|| e.permission.map(str::to_string))
                            .flatten(),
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
    pub whatsapp_number: Option<String>,
    pub telegram_chat_id: Option<String>,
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
            whatsapp_number: user.whatsapp_number.clone(),
            telegram_chat_id: user.telegram_chat_id.clone(),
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
