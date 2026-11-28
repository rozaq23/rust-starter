//! Who has read which announcement. A row's `updated_at` is when it was last read.

use std::collections::HashMap;

use chrono::Utc;
use loco_rs::prelude::*;
use sea_orm::{sea_query::Expr, ActiveValue};

pub use super::_entities::announcement_reads::{self, ActiveModel, Column, Entity, Model};
pub type AnnouncementReads = Entity;

#[async_trait::async_trait]
impl ActiveModelBehavior for ActiveModel {
    async fn before_save<C>(self, _db: &C, insert: bool) -> std::result::Result<Self, DbErr>
    where
        C: ConnectionTrait,
    {
        if !insert && self.updated_at.is_unchanged() {
            let mut this = self;
            this.updated_at = ActiveValue::Set(Utc::now().into());
            Ok(this)
        } else {
            Ok(self)
        }
    }
}

impl Model {
    /// When `user_id` last read each of `announcement_ids` (absent = never).
    ///
    /// # Errors
    /// Database failure.
    pub async fn read_at<C: ConnectionTrait>(
        db: &C,
        user_id: i64,
        announcement_ids: &[i64],
    ) -> ModelResult<HashMap<i64, DateTimeWithTimeZone>> {
        Ok(Entity::find()
            .filter(Column::UserId.eq(user_id))
            .filter(Column::AnnouncementId.is_in(announcement_ids.iter().copied()))
            .all(db)
            .await?
            .into_iter()
            .map(|r| (r.announcement_id, r.updated_at))
            .collect())
    }

    /// Marks the announcements read by `user_id` now; reading one again moves the moment on.
    ///
    /// # Errors
    /// Database failure.
    pub async fn mark(
        db: &DatabaseConnection,
        user_id: i64,
        announcement_ids: &[i64],
    ) -> ModelResult<()> {
        if announcement_ids.is_empty() {
            return Ok(());
        }
        let now: DateTimeWithTimeZone = Utc::now().into();
        let txn = db.begin().await?;
        let seen = Self::read_at(&txn, user_id, announcement_ids).await?;
        if !seen.is_empty() {
            Entity::update_many()
                .col_expr(Column::UpdatedAt, Expr::value(now))
                .filter(Column::UserId.eq(user_id))
                .filter(Column::AnnouncementId.is_in(seen.keys().copied()))
                .exec(&txn)
                .await?;
        }
        let fresh: Vec<ActiveModel> = announcement_ids
            .iter()
            .filter(|id| !seen.contains_key(id))
            .map(|id| ActiveModel {
                user_id: ActiveValue::Set(user_id),
                announcement_id: ActiveValue::Set(*id),
                created_at: ActiveValue::Set(now),
                updated_at: ActiveValue::Set(now),
                ..Default::default()
            })
            .collect();
        if !fresh.is_empty() {
            Entity::insert_many(fresh).exec(&txn).await?;
        }
        txn.commit().await?;
        Ok(())
    }
}
