use std::sync::OnceLock;

use loco_rs::prelude::*;
use regex::Regex;
use serde::Deserialize;
use validator::ValidationError;

use super::_entities::user_roles;

pub use super::_entities::roles::{self, ActiveModel, Entity, Model};

/// Built-in role holding every permission. Cannot be edited or deleted.
pub const SUPER_ADMIN: &str = "super_admin";
/// Built-in role given to every new user.
pub const DEFAULT_ROLE: &str = "employee";
/// Permission key meaning "everything" (only on `super_admin`).
pub const WILDCARD: &str = "*";

/// The permission catalog: `(key, description)`. Keys are `module.group.menu.action`: the part
/// before the action is the key of the sidebar entry the permission belongs to (`MENU` in
/// `views/me.rs`), which is where the permission page and the role editor file it. Add a row
/// here when a new endpoint needs its own permission.
pub const PERMISSIONS: &[(&str, &str)] = &[
    ("core.iam.users.read", "Melihat daftar pengguna"),
    ("core.iam.users.create", "Menambah pengguna"),
    (
        "core.iam.users.update",
        "Mengubah, mengaktifkan/menonaktifkan pengguna, dan mengatur ulang kata sandi",
    ),
    ("core.iam.users.delete", "Menghapus pengguna"),
    ("core.iam.users.impersonate", "Masuk sebagai pengguna lain"),
    ("core.iam.roles.read", "Melihat daftar peran"),
    ("core.iam.roles.create", "Membuat peran"),
    ("core.iam.roles.update", "Mengubah peran"),
    ("core.iam.roles.delete", "Menghapus peran"),
    ("core.iam.roles.assign", "Memberikan peran ke pengguna"),
    ("core.iam.permissions.read", "Melihat daftar permission"),
    ("core.content.media.read", "Melihat pustaka media"),
    (
        "core.content.media.create",
        "Mengunggah dan menata media (folder, ganti nama, pindah, salin)",
    ),
    ("core.content.media.delete", "Menghapus media"),
    ("core.content.announcements.read", "Melihat pengumuman"),
    (
        "core.content.announcements.manage",
        "Membuat, mengubah, dan menghapus pengumuman",
    ),
    ("core.settings.general.read", "Melihat pengaturan Umum"),
    ("core.settings.general.update", "Mengubah pengaturan Umum"),
    ("core.settings.security.read", "Melihat pengaturan Keamanan"),
    (
        "core.settings.security.update",
        "Mengubah pengaturan Keamanan",
    ),
    ("core.settings.display.read", "Melihat pengaturan Tampilan"),
    (
        "core.settings.display.update",
        "Mengubah pengaturan Tampilan",
    ),
    ("core.settings.email.read", "Melihat pengaturan Email"),
    ("core.settings.email.update", "Mengubah pengaturan Email"),
    (
        "core.settings.storage.read",
        "Melihat pengaturan Penyimpanan",
    ),
    (
        "core.settings.storage.update",
        "Mengubah pengaturan Penyimpanan",
    ),
    (
        "core.notifications.senders.read",
        "Melihat pengirim notifikasi (bot, akun WhatsApp, email)",
    ),
    (
        "core.notifications.senders.update",
        "Mengelola pengirim notifikasi dan tokennya",
    ),
    (
        "core.notifications.addresses.read",
        "Melihat alamat penerima notifikasi",
    ),
    (
        "core.notifications.addresses.update",
        "Mengelola alamat penerima notifikasi dan mengirim uji",
    ),
    (
        "core.notifications.routes.read",
        "Melihat aturan ke mana notifikasi dikirim",
    ),
    (
        "core.notifications.routes.update",
        "Mengubah aturan ke mana notifikasi dikirim",
    ),
    (
        "core.notifications.deliveries.read",
        "Melihat riwayat pengiriman notifikasi",
    ),
    (
        "core.settings.api_keys.manage",
        "Membuat dan menghapus API key milik sendiri",
    ),
    ("core.settings.audit_log.read", "Melihat audit log"),
];

fn key_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"^[a-z][a-z0-9_]*$").expect("valid regex"))
}

fn validate_key(key: &str) -> Result<(), ValidationError> {
    if key_re().is_match(key) {
        Ok(())
    } else {
        Err(ValidationError::new("key").with_message(
            "Key must start with a letter and use only lowercase letters, digits and _".into(),
        ))
    }
}

#[allow(clippy::ptr_arg)] // `validator` passes the field as `&Vec<String>`.
fn validate_permission_keys(keys: &Vec<String>) -> Result<(), ValidationError> {
    let known = |k: &str| k == WILDCARD || PERMISSIONS.iter().any(|(p, _)| *p == k);
    match keys.iter().find(|k| !known(k)) {
        None => Ok(()),
        Some(bad) => Err(ValidationError::new("permission_keys")
            .with_message(format!("Unknown permission `{bad}`").into())),
    }
}

#[derive(Debug, Validate, Deserialize)]
pub struct Validator {
    #[validate(custom(function = "validate_key"))]
    pub key: String,
    #[validate(length(min = 2, message = "Name must be at least 2 characters long."))]
    pub name: String,
    #[validate(custom(function = "validate_permission_keys"))]
    pub permission_keys: Vec<String>,
}

impl Validatable for ActiveModel {
    fn validator(&self) -> Box<dyn Validate> {
        Box::new(Validator {
            key: self.key.as_ref().to_owned(),
            name: self.name.as_ref().to_owned(),
            permission_keys: keys_of(self.permission_keys.as_ref()),
        })
    }
}

#[async_trait::async_trait]
impl ActiveModelBehavior for ActiveModel {
    async fn before_save<C>(self, _db: &C, insert: bool) -> std::result::Result<Self, DbErr>
    where
        C: ConnectionTrait,
    {
        self.validate()?;
        if insert {
            let mut this = self;
            if this.pid.is_not_set() {
                this.pid = ActiveValue::Set(Uuid::new_v4());
            }
            return Ok(this);
        }
        if self.updated_at.is_unchanged() {
            let mut this = self;
            this.updated_at = ActiveValue::Set(chrono::Utc::now().into());
            Ok(this)
        } else {
            Ok(self)
        }
    }
}

fn keys_of(json: &serde_json::Value) -> Vec<String> {
    serde_json::from_value(json.clone()).unwrap_or_default()
}

/// Body of `POST /api/internal/roles`.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateParams {
    pub key: String,
    pub name: String,
    pub description: Option<String>,
    pub group_name: Option<String>,
    #[serde(default)]
    pub permission_keys: Vec<String>,
}

/// Body of `PATCH /api/internal/roles/{id}`: every field optional (the roles table only sends `isActive`).
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateParams {
    pub name: Option<String>,
    pub description: Option<String>,
    pub group_name: Option<String>,
    pub is_active: Option<bool>,
    pub permission_keys: Option<Vec<String>>,
}

impl Model {
    /// Permission keys granted by this role.
    #[must_use]
    pub fn permission_keys(&self) -> Vec<String> {
        keys_of(&self.permission_keys)
    }

    /// `super_admin` is fully locked: no edits, no deletion.
    #[must_use]
    pub fn is_locked(&self) -> bool {
        self.key == SUPER_ADMIN
    }

    /// # Errors
    /// DB query error.
    pub async fn list_all(db: &DatabaseConnection) -> ModelResult<Vec<Self>> {
        Ok(Entity::find()
            .order_by_asc(roles::Column::Id)
            .all(db)
            .await?)
    }

    /// The role behind a public id (the `id` the API shows). Not found for a malformed id.
    ///
    /// # Errors
    /// `EntityNotFound` when no role has this pid.
    pub async fn find_by_pid(db: &DatabaseConnection, pid: &str) -> ModelResult<Self> {
        let pid = Uuid::parse_str(pid).map_err(|_| ModelError::EntityNotFound)?;
        Entity::find()
            .filter(roles::Column::Pid.eq(pid))
            .one(db)
            .await?
            .ok_or_else(|| ModelError::EntityNotFound)
    }

    /// Internal ids of the roles with these public ids.
    ///
    /// # Errors
    /// `EntityNotFound` when any pid is malformed or unknown.
    pub async fn ids_for_pids(db: &DatabaseConnection, pids: &[String]) -> ModelResult<Vec<i64>> {
        let pids = pids
            .iter()
            .map(|p| Uuid::parse_str(p).map_err(|_| ModelError::EntityNotFound))
            .collect::<ModelResult<std::collections::BTreeSet<_>>>()?;
        let found = Entity::find()
            .filter(roles::Column::Pid.is_in(pids.iter().copied()))
            .all(db)
            .await?;
        if found.len() == pids.len() {
            Ok(found.into_iter().map(|r| r.id).collect())
        } else {
            Err(ModelError::EntityNotFound)
        }
    }

    /// # Errors
    /// `EntityNotFound` when no role has this key.
    pub async fn find_by_key<C: ConnectionTrait>(db: &C, key: &str) -> ModelResult<Self> {
        Entity::find()
            .filter(roles::Column::Key.eq(key))
            .one(db)
            .await?
            .ok_or_else(|| ModelError::EntityNotFound)
    }

    /// Create a custom (non-system) role.
    ///
    /// # Errors
    /// `EntityAlreadyExists` for a taken key, `Validation` for bad input.
    pub async fn create(db: &DatabaseConnection, params: &CreateParams) -> ModelResult<Self> {
        let txn = db.begin().await?;
        if Self::find_by_key(&txn, &params.key).await.is_ok() {
            return Err(ModelError::EntityAlreadyExists {});
        }
        let role = ActiveModel {
            key: ActiveValue::set(params.key.clone()),
            name: ActiveValue::set(params.name.clone()),
            description: ActiveValue::set(params.description.clone()),
            group_name: ActiveValue::set(params.group_name.clone()),
            is_active: ActiveValue::set(true),
            is_system: ActiveValue::set(false),
            permission_keys: ActiveValue::set(serde_json::json!(params.permission_keys)),
            ..Default::default()
        };
        // Validate here so bad input is a 400 (a failure inside `before_save` surfaces as a 500).
        role.validate()?;
        let role = role.insert(&txn).await?;
        txn.commit().await?;
        Ok(role)
    }
}

impl ActiveModel {
    /// Apply a partial update. Callers must reject locked roles first.
    ///
    /// # Errors
    /// `Validation` for bad input, DB errors.
    pub async fn apply(
        mut self,
        db: &DatabaseConnection,
        params: UpdateParams,
    ) -> ModelResult<Model> {
        let renamed = params.name.is_some();
        if let Some(name) = params.name {
            self.name = ActiveValue::set(name);
        }
        if let Some(description) = params.description {
            self.description = ActiveValue::set(Some(description).filter(|d| !d.is_empty()));
        }
        if let Some(group_name) = params.group_name {
            self.group_name = ActiveValue::set(Some(group_name).filter(|g| !g.is_empty()));
        }
        if let Some(is_active) = params.is_active {
            self.is_active = ActiveValue::set(is_active);
        }
        if let Some(keys) = params.permission_keys {
            self.permission_keys = ActiveValue::set(serde_json::json!(keys));
        }
        self.validate()?;
        let role = self.update(db).await?;
        if renamed {
            // `/api/v1/users` shows role names: their users changed too.
            let members = user_roles::Entity::find()
                .filter(user_roles::Column::RoleId.eq(role.id))
                .all(db)
                .await?;
            super::users::Model::touch(db, members.iter().map(|m| m.user_id).collect()).await?;
        }
        Ok(role)
    }
}
