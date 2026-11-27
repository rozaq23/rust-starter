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
/// icons are keys of `ITEM_ICONS` in frontend/src/lib/menu-icons.ts. Beranda (`/dashboard`)
/// is not an entry: the rail's logo links there.
const MENU: &[(&str, &str, &[MenuEntry])] = &[(
    "core",
    "Core System",
    &[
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
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct MenuSection {
    pub key: String,
    pub label: String,
    pub items: Vec<MenuItem>,
}

/// `GET /api/me/menu`.
#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct Menu {
    pub sections: Vec<MenuSection>,
}

impl Menu {
    /// The menu a user may see.
    #[must_use]
    pub fn new(permissions: &users::Permissions) -> Self {
        let sections = MENU
            .iter()
            .map(|(key, label, entries)| MenuSection {
                key: (*key).to_string(),
                label: (*label).to_string(),
                items: entries
                    .iter()
                    .filter(|e| e.permission.is_none_or(|key| permissions.can(key)))
                    .map(|e| MenuItem {
                        key: e.key.to_string(),
                        label: e.label.to_string(),
                        route: e.route.to_string(),
                        icon: e.icon.to_string(),
                        group_label: e.group.map(str::to_string),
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

/// Places in the permission catalog that stand for several sidebar entries: `(key, label, icon)`.
/// An entry whose key starts with `key.` files its permissions here (see `roles::PERMISSIONS`).
const SHARED_PLACES: &[(&str, &str, &str)] =
    &[("core.settings", "Semua halaman pengaturan", "settings")];

/// The catalog place of a sidebar entry: `(key, label, icon)`.
fn place_of(entry: &MenuEntry) -> (&'static str, &'static str, &'static str) {
    SHARED_PLACES
        .iter()
        .find(|(key, _, _)| {
            entry
                .key
                .strip_prefix(key)
                .is_some_and(|rest| rest.starts_with('.'))
        })
        .copied()
        .unwrap_or((entry.key, entry.label, entry.icon))
}

/// `GET /api/permissions`: the catalog as module → menu group → menu → permission, in sidebar
/// order. A module is a sidebar section; an entry with no group is a group of its own.
#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct PermissionModule {
    pub key: String,
    pub label: String,
    pub groups: Vec<PermissionGroup>,
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct PermissionGroup {
    pub label: String,
    pub menus: Vec<PermissionMenu>,
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct PermissionMenu {
    pub key: String,
    pub label: String,
    pub icon: String,
    pub permissions: Vec<PermissionItem>,
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct PermissionItem {
    pub key: String,
    pub description: String,
}

impl PermissionModule {
    #[must_use]
    pub fn catalog() -> Vec<Self> {
        MENU.iter()
            .map(|(key, label, entries)| {
                let mut groups: Vec<PermissionGroup> = Vec::new();
                for entry in *entries {
                    let (place, place_label, icon) = place_of(entry);
                    let group_label = entry.group.unwrap_or(entry.label);
                    let group = match groups.iter().position(|g| g.label == group_label) {
                        Some(i) => &mut groups[i],
                        None => {
                            groups.push(PermissionGroup {
                                label: group_label.to_string(),
                                menus: Vec::new(),
                            });
                            groups.last_mut().expect("just pushed")
                        }
                    };
                    if group.menus.iter().any(|m| m.key == place) {
                        continue;
                    }
                    let permissions: Vec<_> = roles::PERMISSIONS
                        .iter()
                        .filter(|(_, at, _)| *at == place)
                        .map(|(key, _, description)| PermissionItem {
                            key: (*key).to_string(),
                            description: (*description).to_string(),
                        })
                        .collect();
                    if !permissions.is_empty() {
                        group.menus.push(PermissionMenu {
                            key: place.to_string(),
                            label: place_label.to_string(),
                            icon: icon.to_string(),
                            permissions,
                        });
                    }
                }
                groups.retain(|g| !g.menus.is_empty());
                Self {
                    key: (*key).to_string(),
                    label: (*label).to_string(),
                    groups,
                }
            })
            .filter(|m| !m.groups.is_empty())
            .collect()
    }
}
