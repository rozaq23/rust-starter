//! Which addresses get a team event: `(event_key, address)` pairs set on the Aturan page.

use chrono::Utc;
use loco_rs::prelude::*;
use sea_orm::{ActiveValue, TransactionTrait};

pub use super::_entities::notification_routes::{self, ActiveModel, Column, Entity, Model};
use super::{
    notification_addresses,
    notifications::{kind_of, Kind},
};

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

/// Every route as `(event key, address pid)`.
///
/// # Errors
/// Database failure.
pub async fn all(db: &DatabaseConnection) -> ModelResult<Vec<(String, Uuid)>> {
    Ok(Entity::find()
        .find_also_related(notification_addresses::Entity)
        .all(db)
        .await?
        .into_iter()
        .filter_map(|(route, address)| address.map(|a| (route.event_key, a.pid)))
        .collect())
}

/// Replace the addresses a team event goes to.
///
/// # Errors
/// 400 for a personal or unknown event or an unknown address; database failure.
pub async fn set_for(
    db: &DatabaseConnection,
    event_key: &str,
    address_pids: &[Uuid],
) -> Result<()> {
    if kind_of(event_key) != Some(Kind::Team) {
        return Err(Error::BadRequest(
            "Hanya kejadian tim yang bisa diatur tujuannya.".into(),
        ));
    }
    let mut ids = Vec::new();
    for pid in address_pids {
        let Ok(address) = notification_addresses::Model::find_by_pid(db, pid).await else {
            return Err(Error::BadRequest("Alamat tidak ditemukan.".into()));
        };
        if !ids.contains(&address.id) {
            ids.push(address.id);
        }
    }
    let txn = db.begin().await?;
    Entity::delete_many()
        .filter(Column::EventKey.eq(event_key))
        .exec(&txn)
        .await?;
    for id in ids {
        ActiveModel {
            event_key: ActiveValue::Set(event_key.to_string()),
            notification_address_id: ActiveValue::Set(id),
            ..Default::default()
        }
        .insert(&txn)
        .await?;
    }
    txn.commit().await?;
    Ok(())
}
