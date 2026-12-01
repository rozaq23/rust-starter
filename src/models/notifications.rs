//! The notification engine. A module that has something to tell calls [`emit`] with an event
//! key from [`EVENTS`]:
//!
//! - a **personal** event goes to one user: the bell, plus each personal sender (Notifikasi ›
//!   Pengirim) the user has an address for (email, Telegram chat id, WhatsApp number);
//! - a **team** event goes wherever the admin routed it (Notifikasi › Aturan).
//!
//! Everything outside the bell is a delivery row sent by the `outbound_message` worker, so a
//! broken gateway never fails the caller and every send shows in Notifikasi › Riwayat.

use loco_rs::prelude::*;
use sea_orm::{ActiveValue, QueryOrder, QuerySelect};

pub use super::_entities::notifications::{self, ActiveModel, Entity, Model};
use super::{
    notification_addresses,
    notification_deliveries::{self, NewDelivery},
    notification_senders, users,
};
use crate::workers::outbound_message;

pub type Notifications = Entity;

/// How many notifications the bell shows.
pub const RECENT: u64 = 20;

/// Who an event is for.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    /// One user, who reads "you": never routed to a team.
    Personal,
    /// The addresses the admin routed it to.
    Team,
}

/// Every event the app emits: `(key, kind, Indonesian description)`. Keys are
/// `module.group.menu.event`; the module (first part) groups them on the Aturan page. Team keys
/// are stored on routes, so renaming one needs a migration, as permission keys do.
pub const EVENTS: &[(&str, Kind, &str)] = &[
    (
        "core.account.security.password_changed",
        Kind::Personal,
        "Kata sandi diganti",
    ),
    (
        "core.account.security.mfa_disabled",
        Kind::Personal,
        "Verifikasi dua langkah dimatikan",
    ),
    (
        "core.iam.users.roles_changed",
        Kind::Personal,
        "Peran pengguna diubah",
    ),
    (
        "core.iam.users.password_reset",
        Kind::Personal,
        "Kata sandi diatur ulang admin",
    ),
    (
        "core.iam.users.deactivated",
        Kind::Team,
        "Pengguna dinonaktifkan",
    ),
    (
        "core.iam.users.activated",
        Kind::Team,
        "Pengguna diaktifkan kembali",
    ),
];

/// The kind of an event key; `None` when it is not in [`EVENTS`].
#[must_use]
pub fn kind_of(key: &str) -> Option<Kind> {
    EVENTS
        .iter()
        .find(|(k, ..)| *k == key)
        .map(|(_, kind, _)| *kind)
}

/// What to tell.
pub struct Message<'a> {
    pub title: &'a str,
    pub body: Option<&'a str>,
    /// A route in the SPA, e.g. `/account/security`.
    pub url: Option<&'a str>,
}

/// Emit an event. A personal event needs `recipient`; a team event ignores it.
///
/// # Errors
/// Unknown key, a personal event without a recipient, database failure, or the job queue is
/// unreachable. Never a gateway failure: those are recorded on the delivery.
pub async fn emit(
    ctx: &AppContext,
    key: &str,
    message: &Message<'_>,
    recipient: Option<&users::Model>,
) -> Result<()> {
    let link = message
        .url
        .map(|url| format!("{}{url}", ctx.config.server.full_url()));
    let new = |channel: &str, recipient: String, target: String| NewDelivery {
        event_key: key.to_string(),
        channel: channel.to_string(),
        recipient,
        target,
        thread_id: None,
        title: message.title.to_string(),
        body: message.body.map(str::to_string),
        link: link.clone(),
        sender_id: 0,
        address_id: None,
        user_id: None,
    };
    let mut queued = Vec::new();
    match kind_of(key) {
        None => {
            return Err(Error::Message(format!(
                "unknown notification event `{key}`"
            )))
        }
        Some(Kind::Personal) => {
            let user = recipient.ok_or_else(|| {
                Error::Message(format!("notification event `{key}` needs a recipient"))
            })?;
            ActiveModel {
                user_id: ActiveValue::Set(user.id),
                title: ActiveValue::Set(message.title.to_string()),
                body: ActiveValue::Set(message.body.map(str::to_string)),
                url: ActiveValue::Set(message.url.map(str::to_string)),
                ..Default::default()
            }
            .insert(&ctx.db)
            .await?;
            let contacts = [
                ("email", Some(user.email.clone())),
                ("telegram", user.telegram_chat_id.clone()),
                ("whatsapp", user.whatsapp_number.clone()),
            ];
            for (channel, target) in contacts {
                let Some(target) = target.filter(|t| !t.is_empty()) else {
                    continue;
                };
                let Some(sender) =
                    notification_senders::Model::personal_for(&ctx.db, channel).await?
                else {
                    continue;
                };
                queued.push(NewDelivery {
                    sender_id: sender.id,
                    user_id: Some(user.id),
                    ..new(channel, user.name.clone(), target)
                });
            }
        }
        Some(Kind::Team) => {
            for (address, sender) in notification_addresses::Model::routed(&ctx.db, key).await? {
                queued.push(NewDelivery {
                    sender_id: sender.id,
                    address_id: Some(address.id),
                    thread_id: address.thread_id.clone(),
                    ..new(&sender.channel, address.name, address.target)
                });
            }
        }
    }
    for delivery in queued {
        let row = notification_deliveries::ActiveModel::queue(&ctx.db, delivery).await?;
        outbound_message::Worker::perform_later(
            ctx,
            outbound_message::WorkerArgs { delivery: row.pid },
        )
        .await?;
    }
    Ok(())
}

impl Model {
    /// The newest notifications of a user, and how many are unread.
    ///
    /// # Errors
    /// Database failure.
    pub async fn recent_for(
        db: &DatabaseConnection,
        user_id: i64,
    ) -> ModelResult<(Vec<Self>, u64)> {
        let items = Entity::find()
            .filter(notifications::Column::UserId.eq(user_id))
            .order_by_desc(notifications::Column::Id)
            .limit(RECENT)
            .all(db)
            .await?;
        let unread = Entity::find()
            .filter(notifications::Column::UserId.eq(user_id))
            .filter(notifications::Column::ReadAt.is_null())
            .count(db)
            .await?;
        Ok((items, unread))
    }

    /// Mark one (`Some(pid)`) or all of a user's notifications read.
    ///
    /// # Errors
    /// Database failure.
    pub async fn mark_read(
        db: &DatabaseConnection,
        user_id: i64,
        pid: Option<Uuid>,
    ) -> ModelResult<()> {
        let mut update = Entity::update_many()
            .col_expr(
                notifications::Column::ReadAt,
                sea_orm::sea_query::Expr::value(chrono::Utc::now()),
            )
            .filter(notifications::Column::UserId.eq(user_id))
            .filter(notifications::Column::ReadAt.is_null());
        if let Some(pid) = pid {
            update = update.filter(notifications::Column::Pid.eq(pid));
        }
        update.exec(db).await?;
        Ok(())
    }
}

#[async_trait::async_trait]
impl ActiveModelBehavior for ActiveModel {
    async fn before_save<C>(self, _db: &C, insert: bool) -> std::result::Result<Self, DbErr>
    where
        C: ConnectionTrait,
    {
        if insert {
            let mut this = self;
            this.pid = ActiveValue::Set(Uuid::new_v4());
            return Ok(this);
        }
        Ok(self)
    }
}
