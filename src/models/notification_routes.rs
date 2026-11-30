//! Which addresses get a team event: `(event_key, address)` pairs set on the Aturan page.

use chrono::Utc;
use loco_rs::prelude::*;
use sea_orm::ActiveValue;

pub use super::_entities::notification_routes::{self, ActiveModel, Column, Entity, Model};

pub type NotificationRoutes = Entity;

#[async_trait::async_trait]
impl ActiveModelBehavior for ActiveModel {
    async fn before_save<C>(self, _db: &C, insert: bool) -> std::result::Result<Self, DbErr>
    where
        C: ConnectionTrait,
    {
        let mut this = self;
        if !insert && this.updated_at.is_unchanged() {
            this.updated_at = ActiveValue::Set(Utc::now().into());
        }
        Ok(this)
    }
}
