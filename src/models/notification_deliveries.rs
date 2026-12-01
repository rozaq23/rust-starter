//! Every notification sent outside the app: one row per destination, `queued` until the
//! `outbound_message` worker marks it `sent` or `failed`.
//!
//! ponytail: rows are never pruned; add a scheduler job deleting old ones when the table grows.

use chrono::Utc;
use loco_rs::{model::query, prelude::*};
use sea_orm::{ActiveValue, Condition, QueryOrder};
use serde::Deserialize;

pub use super::_entities::notification_deliveries::{self, ActiveModel, Column, Entity, Model};

pub type NotificationDeliveries = Entity;

pub const QUEUED: &str = "queued";
pub const SENT: &str = "sent";
pub const FAILED: &str = "failed";

/// `GET /api/internal/notify/deliveries` query.
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListParams {
    pub page: Option<u64>,
    pub page_size: Option<u64>,
    /// `queued`, `sent` or `failed`.
    pub status: Option<String>,
    pub channel: Option<String>,
    pub event: Option<String>,
    /// Created at or after this instant (RFC 3339).
    pub from: Option<DateTimeWithTimeZone>,
    /// Created before this instant (RFC 3339).
    pub to: Option<DateTimeWithTimeZone>,
}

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

    /// Newest first, filtered like the audit log.
    ///
    /// # Errors
    /// Database failure.
    pub async fn list(
        db: &DatabaseConnection,
        params: &ListParams,
    ) -> Result<query::PageResponse<Self>> {
        let mut condition = Condition::all();
        let filled =
            |v: &Option<String>| v.as_deref().filter(|s| !s.is_empty()).map(str::to_string);
        if let Some(status) = filled(&params.status) {
            condition = condition.add(Column::Status.eq(status));
        }
        if let Some(channel) = filled(&params.channel) {
            condition = condition.add(Column::Channel.eq(channel));
        }
        if let Some(event) = filled(&params.event) {
            condition = condition.add(Column::EventKey.eq(event));
        }
        if let Some(from) = params.from {
            condition = condition.add(Column::CreatedAt.gte(from));
        }
        if let Some(to) = params.to {
            condition = condition.add(Column::CreatedAt.lt(to));
        }
        let pagination = query::PaginationQuery {
            page_size: params.page_size.unwrap_or(50).clamp(1, 100),
            page: std::cmp::max(params.page.unwrap_or(1), 1),
        };
        let select = Entity::find().order_by_desc(Column::Id);
        query::paginate(db, select, Some(condition), &pagination).await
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
