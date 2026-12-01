//! Where team notifications go: a sender plus its destination (a Telegram chat, group, topic
//! or channel; a WhatsApp number or group; an email address).

use std::collections::HashMap;

use chrono::Utc;
use loco_rs::prelude::*;
use sea_orm::{ActiveValue, JoinType, QueryOrder, QuerySelect, RelationTrait};
use serde::Deserialize;

pub use super::_entities::notification_addresses::{self, ActiveModel, Column, Entity, Model};
use super::{_entities::notification_routes, notification_senders, users};

/// Body of `POST /api/internal/notify/addresses` and `PUT .../{id}`.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddressParams {
    pub name: String,
    pub sender_id: Uuid,
    pub target: String,
    /// Telegram topic id in a group.
    #[serde(default)]
    pub thread_id: Option<String>,
    pub active: bool,
}

fn bad<T>(message: &str) -> Result<T> {
    Err(Error::BadRequest(message.to_string()))
}

/// The cleaned destination for a channel, or why it is not valid.
fn check_target(channel: &str, target: &str) -> std::result::Result<String, &'static str> {
    let target = target.trim();
    match channel {
        "telegram" => {
            let name = target.strip_prefix('@').unwrap_or_default();
            if name.len() >= 5 && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '_') {
                return Ok(target.to_string());
            }
            users::normalize_telegram_chat_id(target)?
                .ok_or("Isi chat ID (mis. -1001234567890) atau @nama_channel.")
        }
        "whatsapp" => {
            if let Some(group) = target.strip_suffix("@g.us") {
                let ok = !group.is_empty()
                    && group
                        .split('-')
                        .all(|p| !p.is_empty() && p.chars().all(|c| c.is_ascii_digit()));
                return if ok {
                    Ok(target.to_string())
                } else {
                    Err("ID grup WhatsApp berbentuk 120363...@g.us.")
                };
            }
            users::normalize_whatsapp(target)?.ok_or("Isi nomor WhatsApp atau ID grup.")
        }
        _ => {
            let ok = target.len() <= 254
                && target
                    .split_once('@')
                    .is_some_and(|(user, host)| !user.is_empty() && host.contains('.'));
            if ok {
                Ok(target.to_lowercase())
            } else {
                Err("Alamat email tidak valid.")
            }
        }
    }
}

pub type NotificationAddresses = Entity;

#[async_trait::async_trait]
impl ActiveModelBehavior for ActiveModel {
    async fn before_save<C>(self, _db: &C, insert: bool) -> std::result::Result<Self, DbErr>
    where
        C: ConnectionTrait,
    {
        let mut this = self;
        if insert {
            this.pid = ActiveValue::Set(Uuid::new_v4());
        } else if this.updated_at.is_unchanged() {
            this.updated_at = ActiveValue::Set(Utc::now().into());
        }
        Ok(this)
    }
}

impl Model {
    /// The active addresses routed for `event_key`, each with its sender (active too).
    ///
    /// # Errors
    /// Database failure.
    pub async fn routed<C: ConnectionTrait>(
        db: &C,
        event_key: &str,
    ) -> ModelResult<Vec<(Self, notification_senders::Model)>> {
        let rows = Entity::find()
            .join(
                JoinType::InnerJoin,
                notification_addresses::Relation::NotificationRoutes.def(),
            )
            .filter(notification_routes::Column::EventKey.eq(event_key))
            .filter(Column::Active.eq(true))
            .find_also_related(notification_senders::Entity)
            .filter(notification_senders::Column::Active.eq(true))
            .order_by_asc(Column::Id)
            .all(db)
            .await?;
        Ok(rows
            .into_iter()
            .filter_map(|(address, sender)| sender.map(|s| (address, s)))
            .collect())
    }
}

impl Model {
    /// Create (`existing = None`) or update an address from the admin's form.
    ///
    /// # Errors
    /// 400 with an Indonesian message when the form is not valid; database failure.
    pub async fn save(
        db: &DatabaseConnection,
        existing: Option<Self>,
        params: &AddressParams,
    ) -> Result<(Self, notification_senders::Model)> {
        let name = params.name.trim();
        if name.is_empty() || name.chars().count() > 100 {
            return bad("Nama wajib diisi (maksimal 100 karakter).");
        }
        let Ok(sender) = notification_senders::Model::find_by_pid(db, &params.sender_id).await
        else {
            return bad("Pengirim tidak ditemukan.");
        };
        if sender.provider == "meta" {
            return bad(
                "Meta Cloud API hanya untuk notifikasi pribadi. Pakai Fonnte atau GOWA untuk tim.",
            );
        }
        let target = match check_target(&sender.channel, &params.target) {
            Ok(target) => target,
            Err(message) => return bad(message),
        };
        let thread_id = params
            .thread_id
            .as_deref()
            .map(str::trim)
            .filter(|t| !t.is_empty());
        if let Some(thread) = thread_id {
            if sender.channel != "telegram" || !thread.chars().all(|c| c.is_ascii_digit()) {
                return bad("ID topik hanya untuk grup Telegram dan berupa angka.");
            }
        }
        let is_new = existing.is_none();
        let mut row = existing.map_or_else(
            || ActiveModel {
                ..Default::default()
            },
            IntoActiveModel::into_active_model,
        );
        row.name = ActiveValue::Set(name.to_string());
        row.notification_sender_id = ActiveValue::Set(sender.id);
        row.target = ActiveValue::Set(target);
        row.thread_id = ActiveValue::Set(thread_id.map(str::to_string));
        row.active = ActiveValue::Set(params.active);
        let saved = if is_new {
            row.insert(db).await?
        } else {
            row.update(db).await?
        };
        Ok((saved, sender))
    }

    /// Every address with its sender and the team events routed to it, by name.
    ///
    /// # Errors
    /// Database failure.
    pub async fn all_with_routes(
        db: &DatabaseConnection,
    ) -> ModelResult<Vec<(Self, notification_senders::Model, Vec<String>)>> {
        let rows = Entity::find()
            .find_also_related(notification_senders::Entity)
            .order_by_asc(Column::Name)
            .all(db)
            .await?;
        let mut events: HashMap<i64, Vec<String>> = HashMap::new();
        for route in notification_routes::Entity::find().all(db).await? {
            events
                .entry(route.notification_address_id)
                .or_default()
                .push(route.event_key);
        }
        Ok(rows
            .into_iter()
            .filter_map(|(address, sender)| {
                let keys = events.remove(&address.id).unwrap_or_default();
                sender.map(|s| (address, s, keys))
            })
            .collect())
    }

    /// # Errors
    /// Not found, or database failure.
    pub async fn find_by_pid(db: &DatabaseConnection, pid: &Uuid) -> ModelResult<Self> {
        Entity::find()
            .filter(Column::Pid.eq(*pid))
            .one(db)
            .await?
            .ok_or(ModelError::EntityNotFound)
    }

    /// Delete the address and its routes.
    ///
    /// # Errors
    /// Database failure.
    pub async fn remove(self, db: &DatabaseConnection) -> ModelResult<()> {
        notification_routes::Entity::delete_many()
            .filter(notification_routes::Column::NotificationAddressId.eq(self.id))
            .exec(db)
            .await?;
        self.delete(db).await?;
        Ok(())
    }
}
