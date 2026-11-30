//! Where team notifications go: a sender plus its destination (a Telegram chat, group, topic
//! or channel; a WhatsApp number or group; an email address).

use chrono::Utc;
use loco_rs::prelude::*;
use sea_orm::{ActiveValue, JoinType, QueryOrder, QuerySelect, RelationTrait};

pub use super::_entities::notification_addresses::{self, ActiveModel, Column, Entity, Model};
use super::{_entities::notification_routes, notification_senders};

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
