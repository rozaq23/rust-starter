//! Permission keys become `module.group.menu.action` (the sidebar entry they belong to), and
//! the single settings pair (`core.setting.read/update`) splits into one pair per settings page.
//! Rewrites the keys stored on roles and API keys; `down` maps them back.

use sea_orm_migration::{
    prelude::*,
    sea_orm::{ConnectionTrait, JsonValue},
};

#[derive(DeriveMigrationName)]
pub struct Migration;

/// The settings pages, each with its own `read`/`update` permission.
const SETTINGS_PAGES: [&str; 6] = [
    "general",
    "security",
    "display",
    "email",
    "storage",
    "notifications",
];

/// `(old prefix, new prefix)`, the action after it unchanged.
const RENAMES: [(&str, &str); 7] = [
    ("iam.user.", "core.iam.users."),
    ("iam.role.", "core.iam.roles."),
    ("iam.permission.", "core.iam.permissions."),
    ("core.media.", "core.content.media."),
    ("core.announcement.", "core.content.announcements."),
    ("core.apikey.", "core.settings.api_keys."),
    ("core.audit.", "core.settings.audit_log."),
];

fn upgrade(key: &str) -> Vec<String> {
    if let Some(action) = key.strip_prefix("core.setting.") {
        return SETTINGS_PAGES
            .iter()
            .map(|page| format!("core.settings.{page}.{action}"))
            .collect();
    }
    RENAMES
        .iter()
        .find_map(|(old, new)| key.strip_prefix(old).map(|action| format!("{new}{action}")))
        .map_or_else(|| vec![key.to_string()], |k| vec![k])
}

fn downgrade(key: &str) -> Vec<String> {
    if let Some(k) = RENAMES
        .iter()
        .find_map(|(old, new)| key.strip_prefix(new).map(|action| format!("{old}{action}")))
    {
        return vec![k];
    }
    let page_action = key
        .strip_prefix("core.settings.")
        .and_then(|rest| rest.split_once('.'))
        .filter(|(page, _)| SETTINGS_PAGES.contains(page));
    match page_action {
        Some((_, action)) => vec![format!("core.setting.{action}")],
        None => vec![key.to_string()],
    }
}

/// Maps every stored `permission_keys` list through `map`, dropping duplicates.
async fn rewrite(m: &SchemaManager<'_>, map: fn(&str) -> Vec<String>) -> Result<(), DbErr> {
    let db = m.get_connection();
    for table in ["roles", "api_keys"] {
        let select = Query::select()
            .columns([Alias::new("id"), Alias::new("permission_keys")])
            .from(Alias::new(table))
            .to_owned();
        for row in db.query_all(&select).await? {
            let id: i32 = row.try_get("", "id")?;
            let stored: JsonValue = row.try_get("", "permission_keys")?;
            let mut keys: Vec<String> = Vec::new();
            for key in stored
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(JsonValue::as_str)
            {
                for next in map(key) {
                    if !keys.contains(&next) {
                        keys.push(next);
                    }
                }
            }
            let update = Query::update()
                .table(Alias::new(table))
                .value(Alias::new("permission_keys"), JsonValue::from(keys))
                .and_where(Expr::col(Alias::new("id")).eq(id))
                .to_owned();
            m.exec_stmt(update).await?;
        }
    }
    Ok(())
}

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, m: &SchemaManager) -> Result<(), DbErr> {
        rewrite(m, upgrade).await
    }

    async fn down(&self, m: &SchemaManager) -> Result<(), DbErr> {
        rewrite(m, downgrade).await
    }
}
