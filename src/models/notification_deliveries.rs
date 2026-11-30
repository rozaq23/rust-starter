//! Every notification sent outside the app: one row per destination, `queued` until the
//! `outbound_message` worker marks it `sent` or `failed`.
//!
//! ponytail: rows are never pruned; add a scheduler job deleting old ones when the table grows.

use chrono::Utc;
use loco_rs::prelude::*;
use sea_orm::ActiveValue;

pub use super::_entities::notification_deliveries::{self, ActiveModel, Column, Entity, Model};

pub type NotificationDeliveries = Entity;

pub const QUEUED: &str = "queued";
pub const SENT: &str = "sent";
pub const FAILED: &str = "failed";

/// What to send, and where.
pub struct NewDelivery {
    pub event_key: String,
    pub channel: String,
    /// Shown in Riwayat: the address name, or the user's name for personal notifications.
    pub recipient: String,
    pub target: String,
    pub thread_id: Option<String>,
    pub title: String,
    pub body: Option<String>,
    pub link: Option<String>,
    pub sender_id: i64,
    pub address_id: Option<i64>,
    pub user_id: Option<i64>,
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

impl ActiveModel {
    /// Write a `queued` row.
    ///
    /// # Errors
    /// Database failure.
    pub async fn queue<C: ConnectionTrait>(db: &C, new: NewDelivery) -> ModelResult<Model> {
        Ok(Self {
            event_key: ActiveValue::Set(new.event_key),
            channel: ActiveValue::Set(new.channel),
            recipient: ActiveValue::Set(new.recipient),
            target: ActiveValue::Set(new.target),
            thread_id: ActiveValue::Set(new.thread_id),
            title: ActiveValue::Set(new.title),
            body: ActiveValue::Set(new.body),
            link: ActiveValue::Set(new.link),
            status: ActiveValue::Set(QUEUED.into()),
            sender_id: ActiveValue::Set(Some(new.sender_id)),
            address_id: ActiveValue::Set(new.address_id),
            user_id: ActiveValue::Set(new.user_id),
            ..Default::default()
        }
        .insert(db)
        .await?)
    }
}

impl Model {
    /// Record how sending went: `sent` with the time, or `failed` with the reason.
    ///
    /// # Errors
    /// Database failure.
    pub async fn mark<C: ConnectionTrait>(
        self,
        db: &C,
        outcome: Result<(), String>,
    ) -> ModelResult<Self> {
        let mut row = self.into_active_model();
        match outcome {
            Ok(()) => {
                row.status = ActiveValue::Set(SENT.into());
                row.sent_at = ActiveValue::Set(Some(Utc::now().into()));
                row.error = ActiveValue::Set(None);
            }
            Err(error) => {
                row.status = ActiveValue::Set(FAILED.into());
                row.error = ActiveValue::Set(Some(error));
            }
        }
        Ok(row.update(db).await?)
    }

    /// # Errors
    /// Not found, or database failure.
    pub async fn find_by_pid<C: ConnectionTrait>(db: &C, pid: &Uuid) -> ModelResult<Self> {
        Entity::find()
            .filter(Column::Pid.eq(*pid))
            .one(db)
            .await?
            .ok_or(ModelError::EntityNotFound)
    }
}
