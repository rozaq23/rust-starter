//! Who sends notifications: Telegram bots, WhatsApp accounts (Fonnte, Meta, GOWA) and the one
//! SMTP sender (Pengaturan › Email). One of each channel may be marked `personal`: it sends
//! the notifications meant for one user to that user's own address.

use axum::http::StatusCode;
use chrono::Utc;
use loco_rs::{controller::ErrorDetail, prelude::*};
use sea_orm::{ActiveValue, PaginatorTrait, QueryOrder};
use serde::{Deserialize, Serialize};

use super::_entities::notification_addresses;
pub use super::_entities::notification_senders::{self, ActiveModel, Column, Entity, Model};

/// `(provider, channel, label)`.
pub const PROVIDERS: &[(&str, &str, &str)] = &[
    ("telegram", "telegram", "Telegram"),
    ("fonnte", "whatsapp", "Fonnte"),
    ("meta", "whatsapp", "Meta WhatsApp Cloud API"),
    ("gowa", "whatsapp", "GOWA"),
    ("smtp", "email", "Email (SMTP)"),
];

/// The channel a provider sends on; `None` for an unknown provider.
#[must_use]
pub fn channel_of(provider: &str) -> Option<&'static str> {
    PROVIDERS
        .iter()
        .find(|(p, ..)| *p == provider)
        .map(|(_, channel, _)| *channel)
}

/// Body of `POST /api/internal/notify/senders` and `PUT …/{id}`. An empty `secret` on save
/// keeps the stored one.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SenderParams {
    pub name: String,
    pub provider: String,
    #[serde(default)]
    pub phone_number_id: String,
    #[serde(default)]
    pub base_url: String,
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub device_id: String,
    #[serde(default)]
    pub secret: String,
    #[serde(default)]
    pub personal: bool,
    pub active: bool,
}

fn bad<T>(message: &str) -> Result<T> {
    Err(Error::BadRequest(message.to_string()))
}

fn is_http(url: &str) -> bool {
    url.starts_with("http://") || url.starts_with("https://")
}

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

impl Model {
    /// Create (`existing = None`) or update a sender from the admin's form.
    ///
    /// # Errors
    /// 400 with an Indonesian message when the form is not valid; database failure.
    pub async fn save(
        db: &DatabaseConnection,
        existing: Option<Self>,
        params: &SenderParams,
    ) -> Result<Self> {
        let name = params.name.trim();
        if name.is_empty() || name.chars().count() > 100 {
            return bad("Nama wajib diisi (maksimal 100 karakter).");
        }
        let Some(channel) = channel_of(&params.provider) else {
            return bad("Penyedia tidak dikenal.");
        };
        // A provider change would send the stored token to another host and could turn a team
        // sender into Meta; a different provider is a new sender.
        if existing
            .as_ref()
            .is_some_and(|s| s.provider != params.provider)
        {
            return bad("Penyedia tidak bisa diganti. Buat pengirim baru.");
        }
        if existing.is_none() && params.provider == "smtp" {
            return bad("Pengirim email hanya satu (memakai Pengaturan › Email).");
        }
        let secret = if params.secret.is_empty() {
            existing
                .as_ref()
                .map(|s| s.secret.clone())
                .unwrap_or_default()
        } else {
            params.secret.trim().to_string()
        };
        let config = SenderConfig {
            phone_number_id: params.phone_number_id.trim().to_string(),
            base_url: params.base_url.trim().trim_end_matches('/').to_string(),
            username: params.username.trim().to_string(),
            device_id: params.device_id.trim().to_string(),
        };
        match params.provider.as_str() {
            "telegram" | "fonnte" | "meta" if secret.is_empty() => {
                return bad("Token wajib diisi.");
            }
            "meta" if config.phone_number_id.is_empty() => {
                return bad("Phone number ID wajib diisi untuk Meta Cloud API.");
            }
            "gowa" if !is_http(&config.base_url) => {
                return bad("Alamat server GOWA harus diawali http:// atau https://.");
            }
            "telegram" if !config.base_url.is_empty() && !is_http(&config.base_url) => {
                return bad("Alamat server Bot API harus diawali http:// atau https://.");
            }
            _ => {}
        }
        let is_new = existing.is_none();
        let mut row = existing.map_or_else(
            || ActiveModel {
                provider: ActiveValue::Set(params.provider.clone()),
                channel: ActiveValue::Set(channel.to_string()),
                ..Default::default()
            },
            IntoActiveModel::into_active_model,
        );
        row.name = ActiveValue::Set(name.to_string());
        row.provider = ActiveValue::Set(params.provider.clone());
        row.channel = ActiveValue::Set(channel.to_string());
        row.config = ActiveValue::Set(serde_json::to_value(&config).unwrap_or_default());
        row.secret = ActiveValue::Set(if params.provider == "smtp" {
            String::new()
        } else {
            secret
        });
        row.personal = ActiveValue::Set(params.personal);
        row.active = ActiveValue::Set(params.active);
        let saved = if is_new {
            row.insert(db).await?
        } else {
            row.update(db).await?
        };
        if saved.personal {
            // One personal sender per channel.
            Entity::update_many()
                .col_expr(Column::Personal, sea_orm::sea_query::Expr::value(false))
                .filter(Column::Channel.eq(channel))
                .filter(Column::Id.ne(saved.id))
                .exec(db)
                .await?;
        }
        Ok(saved)
    }

    /// How many addresses send through this sender.
    ///
    /// # Errors
    /// Database failure.
    pub async fn address_count(&self, db: &DatabaseConnection) -> ModelResult<u64> {
        Ok(notification_addresses::Entity::find()
            .filter(notification_addresses::Column::NotificationSenderId.eq(self.id))
            .count(db)
            .await?)
    }

    /// Delete a sender no address uses. The SMTP sender stays (it can be switched off).
    ///
    /// # Errors
    /// 400 for the SMTP sender, 409 while addresses use it; database failure.
    pub async fn remove(self, db: &DatabaseConnection) -> Result<()> {
        if self.provider == "smtp" {
            return bad("Pengirim email tidak bisa dihapus; matikan saja bila tidak dipakai.");
        }
        if self.address_count(db).await? > 0 {
            return Err(Error::CustomError(
                StatusCode::CONFLICT,
                ErrorDetail::new(
                    "conflict",
                    "Pengirim ini masih dipakai alamat. Hapus atau pindahkan alamatnya dulu.",
                ),
            ));
        }
        self.delete(db).await?;
        Ok(())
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

    /// Every sender, by name.
    ///
    /// # Errors
    /// Database failure.
    pub async fn all(db: &DatabaseConnection) -> ModelResult<Vec<Self>> {
        Ok(Entity::find().order_by_asc(Column::Name).all(db).await?)
    }
}
