//! Notifications to a user: always in-app (the bell), and also by email, Telegram
//! and WhatsApp when those are set up in Pengaturan > Notifikasi and the user gave
//! an address for them.

use loco_rs::prelude::*;
use sea_orm::{ActiveValue, QueryOrder, QuerySelect};
use serde_json::json;

pub use super::_entities::notifications::{self, ActiveModel, Entity, Model};
use super::{app_settings, users};
use crate::{
    mailers::account::{Account, Template},
    workers::outbound_message::{self, chats_for},
};

pub type Notifications = Entity;

/// How many notifications the bell shows.
pub const RECENT: u64 = 20;

/// What to tell the user.
pub struct Notice<'a> {
    pub title: &'a str,
    pub body: Option<&'a str>,
    /// A route in the SPA, e.g. `/account/security`.
    pub url: Option<&'a str>,
}

impl Notice<'_> {
    /// Plain-text version for chats and email.
    fn text(&self, link: Option<&str>) -> String {
        let mut text = self.title.to_string();
        if let Some(body) = self.body {
            text.push_str("\n\n");
            text.push_str(body);
        }
        if let Some(link) = link {
            text.push_str("\n\n");
            text.push_str(link);
        }
        text
    }
}

impl Model {
    /// Notify a user on every channel available to them. The in-app row is written
    /// now; email and chats are queued, so a broken gateway never fails the caller.
    ///
    /// # Errors
    /// Database failure, or the job queue is unreachable.
    pub async fn send(ctx: &AppContext, user: &users::Model, notice: &Notice<'_>) -> Result<Self> {
        let row = ActiveModel {
            user_id: ActiveValue::Set(user.id),
            title: ActiveValue::Set(notice.title.to_string()),
            body: ActiveValue::Set(notice.body.map(str::to_string)),
            url: ActiveValue::Set(notice.url.map(str::to_string)),
            ..Default::default()
        }
        .insert(&ctx.db)
        .await?;

        let values = app_settings::Model::current(ctx).await?;
        let link = notice
            .url
            .map(|url| format!("{}{url}", ctx.config.server.full_url()));
        if values.notify_by_email() {
            Account::deliver_later(
                ctx,
                Template::Notification,
                &user.email,
                json!({ "title": notice.title, "body": notice.body, "link": link }),
            )
            .await?;
        }
        for (chat, to) in chats_for(&values, user) {
            outbound_message::Worker::perform_later(
                ctx,
                outbound_message::WorkerArgs {
                    chat,
                    to,
                    text: notice.text(link.as_deref()),
                },
            )
            .await?;
        }
        Ok(row)
    }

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
