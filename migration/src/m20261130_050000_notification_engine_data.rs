//! Notifications move from Pengaturan › Notifikasi to their own pages.
//!
//! - The one Telegram token and the one WhatsApp gateway in `app_settings` become senders
//!   marked `personal`. The email on/off switch becomes the SMTP sender's `personal` flag.
//! - `core.settings.notifications.read`/`.update` on roles become the
//!   `core.notifications.*` keys of the four pages.
//!
//! `down` puts the personal senders back into `app_settings` and maps the keys back.

use std::collections::BTreeMap;

use sea_orm_migration::{
    prelude::*,
    sea_orm::{ConnectionTrait, JsonValue},
};

#[derive(DeriveMigrationName)]
pub struct Migration;

const OLD_READ: &str = "core.settings.notifications.read";
const OLD_UPDATE: &str = "core.settings.notifications.update";
const NEW_READ: [&str; 4] = [
    "core.notifications.senders.read",
    "core.notifications.addresses.read",
    "core.notifications.routes.read",
    "core.notifications.deliveries.read",
];
const NEW_UPDATE: [&str; 3] = [
    "core.notifications.senders.update",
    "core.notifications.addresses.update",
    "core.notifications.routes.update",
];

fn upgrade(key: &str) -> Vec<String> {
    match key {
        OLD_READ => NEW_READ.iter().map(ToString::to_string).collect(),
        OLD_UPDATE => NEW_UPDATE.iter().map(ToString::to_string).collect(),
        _ => vec![key.to_string()],
    }
}

fn downgrade(key: &str) -> Vec<String> {
    if NEW_READ.contains(&key) {
        vec![OLD_READ.to_string()]
    } else if NEW_UPDATE.contains(&key) {
        vec![OLD_UPDATE.to_string()]
    } else {
        vec![key.to_string()]
    }
}

async fn rewrite_roles(m: &SchemaManager<'_>, map: fn(&str) -> Vec<String>) -> Result<(), DbErr> {
    let db = m.get_connection();
    let select = Query::select()
        .columns([Alias::new("id"), Alias::new("permission_keys")])
        .from(Alias::new("roles"))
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
            .table(Alias::new("roles"))
            .value(Alias::new("permission_keys"), JsonValue::from(keys))
            .and_where(Expr::col(Alias::new("id")).eq(id))
            .to_owned();
        m.exec_stmt(update).await?;
    }
    Ok(())
}

/// The stored `notifications.*` settings, by key.
async fn old_settings(m: &SchemaManager<'_>) -> Result<BTreeMap<String, JsonValue>, DbErr> {
    let select = Query::select()
        .columns([Alias::new("key"), Alias::new("value")])
        .from(Alias::new("app_settings"))
        .and_where(Expr::col(Alias::new("group")).eq("notifications"))
        .to_owned();
    let mut out = BTreeMap::new();
    for row in m.get_connection().query_all(&select).await? {
        out.insert(row.try_get("", "key")?, row.try_get("", "value")?);
    }
    Ok(out)
}

#[allow(clippy::too_many_arguments)]
async fn insert_sender(
    m: &SchemaManager<'_>,
    name: &str,
    channel: &str,
    provider: &str,
    config: JsonValue,
    secret: &str,
    personal: bool,
) -> Result<(), DbErr> {
    let insert = Query::insert()
        .into_table(Alias::new("notification_senders"))
        .columns([
            Alias::new("pid"),
            Alias::new("name"),
            Alias::new("channel"),
            Alias::new("provider"),
            Alias::new("config"),
            Alias::new("secret"),
            Alias::new("personal"),
            Alias::new("active"),
            Alias::new("created_at"),
            Alias::new("updated_at"),
        ])
        .values_panic([
            uuid::Uuid::new_v4().into(),
            name.into(),
            channel.into(),
            provider.into(),
            config.into(),
            secret.into(),
            personal.into(),
            true.into(),
            Expr::current_timestamp(),
            Expr::current_timestamp(),
        ])
        .to_owned();
    m.exec_stmt(insert).await
}

async fn insert_setting(m: &SchemaManager<'_>, key: &str, value: JsonValue) -> Result<(), DbErr> {
    let insert = Query::insert()
        .into_table(Alias::new("app_settings"))
        .columns([
            Alias::new("group"),
            Alias::new("key"),
            Alias::new("value"),
            Alias::new("created_at"),
            Alias::new("updated_at"),
        ])
        .values_panic([
            "notifications".into(),
            key.into(),
            value.into(),
            Expr::current_timestamp(),
            Expr::current_timestamp(),
        ])
        .to_owned();
    m.exec_stmt(insert).await
}

fn text(settings: &BTreeMap<String, JsonValue>, key: &str) -> String {
    settings
        .get(key)
        .and_then(JsonValue::as_str)
        .unwrap_or_default()
        .to_string()
}

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, m: &SchemaManager) -> Result<(), DbErr> {
        let old = old_settings(m).await?;
        let email = old
            .get("email_enabled")
            .and_then(JsonValue::as_bool)
            .unwrap_or(true);
        insert_sender(
            m,
            "Email",
            "email",
            "smtp",
            JsonValue::Object(Default::default()),
            "",
            email,
        )
        .await?;

        let telegram = text(&old, "telegram_bot_token");
        if !telegram.is_empty() {
            insert_sender(
                m,
                "Bot Telegram",
                "telegram",
                "telegram",
                JsonValue::Object(Default::default()),
                &telegram,
                true,
            )
            .await?;
        }

        let provider = text(&old, "whatsapp_provider");
        let token = text(&old, "whatsapp_token");
        if matches!(provider.as_str(), "fonnte" | "meta") && !token.is_empty() {
            let config =
                serde_json::json!({ "phone_number_id": text(&old, "whatsapp_phone_number_id") });
            let name = if provider == "meta" {
                "WhatsApp (Meta)"
            } else {
                "WhatsApp (Fonnte)"
            };
            insert_sender(m, name, "whatsapp", &provider, config, &token, true).await?;
        }

        let delete = Query::delete()
            .from_table(Alias::new("app_settings"))
            .and_where(Expr::col(Alias::new("group")).eq("notifications"))
            .to_owned();
        m.exec_stmt(delete).await?;

        rewrite_roles(m, upgrade).await
    }

    async fn down(&self, m: &SchemaManager) -> Result<(), DbErr> {
        let select = Query::select()
            .columns([
                Alias::new("channel"),
                Alias::new("provider"),
                Alias::new("config"),
                Alias::new("secret"),
                Alias::new("personal"),
            ])
            .from(Alias::new("notification_senders"))
            .to_owned();
        for row in m.get_connection().query_all(&select).await? {
            let channel: String = row.try_get("", "channel")?;
            let provider: String = row.try_get("", "provider")?;
            let config: JsonValue = row.try_get("", "config")?;
            let secret: String = row.try_get("", "secret")?;
            let personal: bool = row.try_get("", "personal")?;
            match (channel.as_str(), personal) {
                ("email", _) => insert_setting(m, "email_enabled", personal.into()).await?,
                ("telegram", true) => {
                    insert_setting(m, "telegram_bot_token", secret.into()).await?
                }
                ("whatsapp", true) if provider != "gowa" => {
                    insert_setting(m, "whatsapp_provider", provider.into()).await?;
                    insert_setting(m, "whatsapp_token", secret.into()).await?;
                    let phone = config
                        .get("phone_number_id")
                        .cloned()
                        .unwrap_or_else(|| "".into());
                    insert_setting(m, "whatsapp_phone_number_id", phone).await?;
                }
                _ => {}
            }
        }
        rewrite_roles(m, downgrade).await
    }
}
