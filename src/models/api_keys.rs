//! API keys: let other systems (an HRIS, scripts) call the public API (`/api/v1`) as a
//! user, limited to the scopes chosen on the key and optionally expiring.
//!
//! A key looks like `sk_<prefix>_<secret>`. Only its SHA-256 hash is stored (the key
//! is long and random, so a slow password hash adds nothing); the prefix finds the
//! row and is shown in the list so people can tell their keys apart.

use chrono::{Duration, Utc};
use loco_rs::{hash, prelude::*};
use sea_orm::{ActiveValue, QueryOrder};
use serde::Deserialize;
use serde_json::json;
use sha2::{Digest, Sha256};

pub use super::_entities::api_keys::{self, ActiveModel, Entity, Model};
use super::users;

pub type ApiKeys = Entity;

pub const KEY_PREFIX: &str = "sk_";
/// `last_used_at` is written at most this often per key.
const TOUCH_EVERY_SECONDS: i64 = 60;

fn digest(key: &str) -> String {
    format!("{:x}", Sha256::digest(key.as_bytes()))
}

/// What a key may do on `/api/v1`: `(scope, Indonesian description, the internal permission
/// its owner must hold)`. A key carries scopes, never internal permission keys, so the public
/// API stays small and stable whatever the SPA's permissions become. New public endpoints add
/// their scope here.
pub const SCOPES: &[(&str, &str, &str)] = &[
    (
        "users.read",
        "Membaca daftar dan detail pengguna",
        "core.iam.users.read",
    ),
    (
        "users.status",
        "Menonaktifkan dan mengaktifkan kembali pengguna",
        "core.iam.users.update",
    ),
];

/// The internal permission behind a scope; `None` for an unknown scope.
#[must_use]
pub fn scope_permission(scope: &str) -> Option<&'static str> {
    SCOPES
        .iter()
        .find(|(s, _, _)| *s == scope)
        .map(|(_, _, permission)| *permission)
}

/// Body of `POST /api/internal/api-keys`.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateParams {
    pub name: String,
    pub scopes: Vec<String>,
    /// `None` = never expires.
    pub expires_in_days: Option<u32>,
}

impl Model {
    /// The scopes on this key (stored in the `permission_keys` column).
    #[must_use]
    pub fn scopes(&self) -> Vec<String> {
        serde_json::from_value(self.permission_keys.clone()).unwrap_or_default()
    }

    #[must_use]
    pub fn is_expired(&self) -> bool {
        self.expires_at.is_some_and(|at| at <= Utc::now())
    }

    /// Create a key for `owner`; returns it with the full key, shown only this once.
    ///
    /// # Errors
    /// `BadRequest` for invalid input or scopes the owner may not grant.
    pub async fn create(
        db: &DatabaseConnection,
        owner: &users::Model,
        params: &CreateParams,
    ) -> Result<(Self, String)> {
        let name = params.name.trim();
        if !(2..=60).contains(&name.chars().count()) {
            return Err(Error::BadRequest("Nama key 2–60 karakter.".into()));
        }
        if params.scopes.is_empty() {
            return Err(Error::BadRequest("Pilih minimal satu akses.".into()));
        }
        let held = owner.permissions(db).await?;
        for scope in &params.scopes {
            if !scope_permission(scope).is_some_and(|p| held.can(p)) {
                return Err(Error::BadRequest(format!(
                    "Akses `{scope}` tidak dikenal atau tidak Anda miliki."
                )));
            }
        }
        if params
            .expires_in_days
            .is_some_and(|d| !(1..=3650).contains(&d))
        {
            return Err(Error::BadRequest("Masa berlaku 1–3650 hari.".into()));
        }

        let prefix = hash::random_string(8);
        let key = format!("{KEY_PREFIX}{prefix}_{}", hash::random_string(40));
        let model = ActiveModel {
            user_id: ActiveValue::Set(owner.id),
            name: ActiveValue::Set(name.to_string()),
            prefix: ActiveValue::Set(prefix),
            key_hash: ActiveValue::Set(digest(&key)),
            permission_keys: ActiveValue::Set(json!(params.scopes)),
            expires_at: ActiveValue::Set(
                params
                    .expires_in_days
                    .map(|d| (Utc::now() + Duration::days(i64::from(d))).into()),
            ),
            ..Default::default()
        }
        .insert(db)
        .await?;
        Ok((model, key))
    }

    /// The live key and its owner for a presented key; `None` when it is unknown,
    /// expired, or the owner can no longer sign in.
    ///
    /// # Errors
    /// Database failure.
    pub async fn authenticate(
        db: &DatabaseConnection,
        key: &str,
    ) -> ModelResult<Option<(Self, users::Model)>> {
        let Some(prefix) = key
            .strip_prefix(KEY_PREFIX)
            .and_then(|rest| rest.split_once('_'))
            .map(|(prefix, _)| prefix)
        else {
            return Ok(None);
        };
        let Some(found) = Entity::find()
            .filter(api_keys::Column::Prefix.eq(prefix))
            .one(db)
            .await?
        else {
            return Ok(None);
        };
        if found.key_hash != digest(key) || found.is_expired() {
            return Ok(None);
        }
        let Some(owner) = users::Entity::find_by_id(found.user_id).one(db).await? else {
            return Ok(None);
        };
        if !owner.can_sign_in() {
            return Ok(None);
        }
        let stale = found
            .last_used_at
            .is_none_or(|at| at + Duration::seconds(TOUCH_EVERY_SECONDS) < Utc::now());
        let found = if stale {
            let mut active = found.into_active_model();
            active.last_used_at = ActiveValue::Set(Some(Utc::now().into()));
            active.update(db).await?
        } else {
            found
        };
        Ok(Some((found, owner)))
    }

    /// A user's keys, newest first.
    ///
    /// # Errors
    /// Database failure.
    pub async fn list_for(db: &DatabaseConnection, user_id: i64) -> ModelResult<Vec<Self>> {
        Ok(Entity::find()
            .filter(api_keys::Column::UserId.eq(user_id))
            .order_by_desc(api_keys::Column::Id)
            .all(db)
            .await?)
    }

    /// A key of this user (`EntityNotFound` for someone else's).
    ///
    /// # Errors
    /// `EntityNotFound`; database failure.
    pub async fn find_own(db: &DatabaseConnection, user_id: i64, pid: &Uuid) -> ModelResult<Self> {
        Entity::find()
            .filter(api_keys::Column::Pid.eq(*pid))
            .filter(api_keys::Column::UserId.eq(user_id))
            .one(db)
            .await?
            .ok_or(ModelError::EntityNotFound)
    }

    /// The key behind an access token minted for it (see `controllers::access`).
    ///
    /// # Errors
    /// `EntityNotFound`; database failure.
    pub async fn find_by_pid(db: &DatabaseConnection, pid: &Uuid) -> ModelResult<Self> {
        Entity::find()
            .filter(api_keys::Column::Pid.eq(*pid))
            .one(db)
            .await?
            .ok_or(ModelError::EntityNotFound)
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
        if self.updated_at.is_unchanged() {
            let mut this = self;
            this.updated_at = ActiveValue::Set(Utc::now().into());
            return Ok(this);
        }
        Ok(self)
    }
}

#[cfg(test)]
mod tests {
    use super::digest;

    #[test]
    fn the_stored_hash_is_sha256_hex() {
        assert_eq!(
            digest("abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }
}
