//! Who sends notifications: Telegram bots, WhatsApp accounts (Fonnte, Meta, GOWA) and the one
//! SMTP sender (Pengaturan › Email). One of each channel may be marked `personal`: it sends
//! the notifications meant for one user to that user's own address.

use chrono::Utc;
use loco_rs::prelude::*;
use sea_orm::{ActiveValue, QueryOrder};
use serde::{Deserialize, Serialize};

pub use super::_entities::notification_senders::{self, ActiveModel, Column, Entity, Model};

pub type NotificationSenders = Entity;

/// The non-secret settings a provider needs; empty when unused.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct SenderConfig {
    /// Meta Cloud API: the sending number's id.
    pub phone_number_id: String,
    /// GOWA: where the server listens, e.g. `http://gowa:3000`.
    pub base_url: String,
    /// GOWA basic auth user (the password is the secret).
    pub username: String,
    /// GOWA `X-Device-Id`, needed when the server holds several devices.
    pub device_id: String,
}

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
    #[must_use]
    pub fn config(&self) -> SenderConfig {
        serde_json::from_value(self.config.clone()).unwrap_or_default()
    }

    /// The active sender marked for personal notifications on `channel`.
    ///
    /// # Errors
    /// Database failure.
    pub async fn personal_for<C: ConnectionTrait>(
        db: &C,
        channel: &str,
    ) -> ModelResult<Option<Self>> {
        Ok(Entity::find()
            .filter(Column::Channel.eq(channel))
            .filter(Column::Personal.eq(true))
            .filter(Column::Active.eq(true))
            .order_by_asc(Column::Id)
            .one(db)
            .await?)
    }
}
