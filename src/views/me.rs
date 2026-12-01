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
/// Notification senders, addresses, rules and history.
const NOTIFY: Option<&str> = Some("Notifikasi");
/// System configuration and the tools that watch over it (API keys, audit log). The frontend
/// always puts this group last in a section.
const SETTINGS: Option<&str> = Some("Pengaturan");

/// The sidebar: `(module key, label, entries)`. Add an entry here when you add a page; icons are
/// keys of `ITEM_ICONS` in frontend/src/lib/menu-icons.ts. Entry keys are `module.group.menu`,
/// the prefix of the permissions that belong to the page (`roles::PERMISSIONS`). Beranda
/// (`/dashboard`) is not an entry: the rail's logo links there.
const MENU: &[(&str, &str, &[MenuEntry])] = &[(
    "core",
    "Core System",
    &[
        entry(
            "core.iam.users",
            "Users",
            "/core/users",
            "users",
            IAM,
            Some("core.iam.users.read"),
        ),
        entry(
            "core.iam.roles",
            "Roles",
            "/core/roles",
            "shield",
            IAM,
            Some("core.iam.roles.read"),
        ),
        entry(
            "core.iam.permissions",
            "Permission",
            "/core/permissions",
            "key",
            IAM,
            Some("core.iam.permissions.read"),
        ),
        entry(
            "core.content.media",
            "Media",
            "/core/media",
            "images",
            CONTENT,
            Some("core.content.media.read"),
        ),
        entry(
            "core.content.announcements",
            "Pengumuman",
            "/core/announcements",
            "megaphone",
            CONTENT,
            Some("core.content.announcements.read"),
        ),
        entry(
            "core.notifications.senders",
            "Pengirim",
            "/core/notifications/senders",
            "send",
            NOTIFY,
            Some("core.notifications.senders.read"),
        ),
        entry(
            "core.notifications.addresses",
            "Alamat",
            "/core/notifications/addresses",
            "at-sign",
            NOTIFY,
            Some("core.notifications.addresses.read"),
        ),
        entry(
            "core.notifications.routes",
            "Aturan",
            "/core/notifications/routes",
            "route",
            NOTIFY,
            Some("core.notifications.routes.read"),
        ),
        entry(
            "core.notifications.deliveries",
            "Riwayat",
            "/core/notifications/deliveries",
            "history",
            NOTIFY,
            Some("core.notifications.deliveries.read"),
        ),
        entry(
            "core.settings.general",
            "Umum",
            "/core/settings/general",
            "sliders-horizontal",
            SETTINGS,
            Some("core.settings.general.read"),
        ),
        entry(
            "core.settings.security",
            "Keamanan",
            "/core/settings/security",
            "shield-check",
            SETTINGS,
            Some("core.settings.security.read"),
        ),
        entry(
            "core.settings.display",
            "Tampilan",
            "/core/settings/display",
            "swatch-book",
            SETTINGS,
            Some("core.settings.display.read"),
        ),
        entry(
            "core.settings.email",
            "Email",
            "/core/settings/email",
            "mail",
            SETTINGS,
            Some("core.settings.email.read"),
        ),
        entry(
            "core.settings.storage",
            "Penyimpanan",
            "/core/settings/storage",
            "hard-drive",
            SETTINGS,
            Some("core.settings.storage.read"),
        ),
        entry(
            "core.settings.api_keys",
            "API keys",
            "/core/api-keys",
            "key",
            SETTINGS,
            Some("core.settings.api_keys.manage"),
        ),
        entry(
            "core.settings.audit_log",
            "Audit log",
            "/core/audit-log",
            "history",
            SETTINGS,
            Some("core.settings.audit_log.read"),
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

/// `GET /api/internal/me/menu`.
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

/// `GET /api/internal/me/profile`.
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
                .map(|k| format!("/api/internal/me/avatar/{k}")),
            mfa_enabled: user.mfa_enabled(),
            mfa_setup_required,
            roles: roles.iter().map(|r| r.name.clone()).collect(),
            whatsapp_number: user.whatsapp_number.clone(),
            telegram_chat_id: user.telegram_chat_id.clone(),
        }
    }
}

/// `GET /api/internal/permissions`: the catalog as module → menu group → menu → permission, in sidebar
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
                    let permissions: Vec<_> = roles::PERMISSIONS
                        .iter()
                        .filter(|(k, _)| {
                            k.rsplit_once('.')
                                .is_some_and(|(menu, _)| menu == entry.key)
                        })
                        .map(|(k, description)| PermissionItem {
                            key: (*k).to_string(),
                            description: (*description).to_string(),
                        })
                        .collect();
                    if permissions.is_empty() {
                        continue;
                    }
                    let group_label = entry.group.unwrap_or(entry.label);
                    let menu = PermissionMenu {
                        key: entry.key.to_string(),
                        label: entry.label.to_string(),
                        icon: entry.icon.to_string(),
                        permissions,
                    };
                    match groups.iter_mut().find(|g| g.label == group_label) {
                        Some(group) => group.menus.push(menu),
                        None => groups.push(PermissionGroup {
                            label: group_label.to_string(),
                            menus: vec![menu],
                        }),
                    }
                }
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
