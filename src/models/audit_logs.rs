//! Audit log: who did what, to what, when and from where. Rows are only ever added.

use loco_rs::model::query::{self, PageResponse, PaginationQuery};
use sea_orm::{
    entity::prelude::*,
    sea_query::{Expr, ExprTrait, Func},
    ActiveValue, Condition, QueryOrder,
};
use serde::Deserialize;
use serde_json::Value;

pub use super::_entities::audit_logs::{self, ActiveModel, Entity, Model};

pub type AuditLogs = Entity;

const MAX_PAGE_SIZE: u64 = 100;

/// Every action that is recorded: `(key, label)`. The key's prefix is its area.
pub const ACTIONS: &[(&str, &str)] = &[
    ("auth.login", "Masuk"),
    ("auth.login_failed", "Gagal masuk"),
    ("auth.logout", "Keluar"),
    ("auth.password_changed", "Mengganti kata sandi"),
    ("auth.password_reset", "Atur ulang kata sandi lewat email"),
    ("auth.invite_accepted", "Menerima undangan"),
    ("auth.mfa_enabled", "Mengaktifkan 2FA"),
    ("auth.mfa_disabled", "Menonaktifkan 2FA"),
    ("auth.sessions_revoked", "Mengakhiri sesi"),
    (
        "auth.impersonation_started",
        "Mulai menyamar sebagai pengguna",
    ),
    ("user.created", "Membuat pengguna"),
    ("user.invited", "Mengundang pengguna"),
    ("user.roles_changed", "Mengubah peran pengguna"),
    ("user.activated", "Mengaktifkan pengguna"),
    ("user.deactivated", "Menonaktifkan pengguna"),
    ("user.password_reset", "Mengatur ulang kata sandi pengguna"),
    ("user.archived", "Mengarsipkan pengguna"),
    ("user.restored", "Memulihkan pengguna"),
    ("user.purged", "Menghapus permanen pengguna"),
    ("role.created", "Membuat peran"),
    ("role.updated", "Mengubah peran"),
    ("role.deleted", "Menghapus peran"),
    ("setting.updated", "Mengubah pengaturan"),
    ("media.uploaded", "Mengunggah media"),
    ("media.deleted", "Menghapus media"),
    ("media.folder_created", "Membuat folder media"),
    ("media.renamed", "Mengganti nama media"),
    ("media.moved", "Memindahkan media"),
    ("media.copied", "Menyalin media"),
    (
        "media.storage_moved",
        "Memindahkan file media ke penyimpanan aktif",
    ),
    ("announcement.created", "Membuat pengumuman"),
    ("announcement.updated", "Mengubah pengumuman"),
    ("announcement.deleted", "Menghapus pengumuman"),
    ("apikey.created", "Membuat API key"),
    ("apikey.deleted", "Menghapus API key"),
    ("notify.sender.created", "Menambah pengirim notifikasi"),
    ("notify.sender.updated", "Mengubah pengirim notifikasi"),
    ("notify.sender.deleted", "Menghapus pengirim notifikasi"),
    ("notify.address.created", "Menambah alamat notifikasi"),
    ("notify.address.updated", "Mengubah alamat notifikasi"),
    ("notify.address.deleted", "Menghapus alamat notifikasi"),
    ("notify.routes.updated", "Mengubah aturan notifikasi"),
];

/// The admin-facing label of an action key.
#[must_use]
pub fn action_label(key: &str) -> &str {
    ACTIONS
        .iter()
        .find(|(k, _)| *k == key)
        .map_or(key, |(_, label)| label)
}

/// One event to record.
pub struct Entry<'a> {
    /// Email of whoever acted (or tried to: a failed login records the email typed).
    pub actor: Option<&'a str>,
    /// A key from [`ACTIONS`].
    pub action: &'static str,
    /// What was acted on, readable as-is (an email, a role key).
    pub target: Option<&'a str>,
    /// Extra facts; never secrets.
    pub details: Option<Value>,
    pub ip_address: Option<String>,
    pub user_agent: Option<String>,
}

impl Entry<'_> {
    /// # Errors
    /// Database failure.
    pub async fn save(self, db: &DatabaseConnection) -> ModelResult<()> {
        debug_assert!(
            ACTIONS.iter().any(|(k, _)| *k == self.action),
            "unknown audit action {}",
            self.action
        );
        ActiveModel {
            actor_email: ActiveValue::Set(self.actor.map(str::to_string)),
            action: ActiveValue::Set(self.action.to_string()),
            target: ActiveValue::Set(self.target.map(str::to_string)),
            details: ActiveValue::Set(self.details),
            ip_address: ActiveValue::Set(self.ip_address),
            user_agent: ActiveValue::Set(self.user_agent),
            ..Default::default()
        }
        .insert(db)
        .await?;
        Ok(())
    }
}

/// `GET /api/internal/audit-logs` query.
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListParams {
    pub page: Option<u64>,
    pub page_size: Option<u64>,
    /// Matches the actor's email or the target, case-insensitively.
    pub search: Option<String>,
    /// An exact action key, or an area such as `auth`.
    pub action: Option<String>,
    /// Recorded at or after this instant (RFC 3339).
    pub from: Option<DateTimeWithTimeZone>,
    /// Recorded before this instant (RFC 3339); the page sends the start of the day after.
    pub to: Option<DateTimeWithTimeZone>,
}

impl Model {
    /// Newest first.
    ///
    /// # Errors
    /// Database failure.
    pub async fn list(
        db: &DatabaseConnection,
        params: &ListParams,
    ) -> loco_rs::Result<PageResponse<Self>> {
        let mut condition = Condition::all();
        if let Some(search) = params
            .search
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            // LOWER() LIKE behaves the same on SQLite and Postgres.
            let pattern = format!("%{}%", search.to_lowercase());
            let like = |col: audit_logs::Column| {
                Expr::expr(Func::lower(Expr::col((Entity, col)))).like(pattern.as_str())
            };
            condition = condition.add(
                Condition::any()
                    .add(like(audit_logs::Column::ActorEmail))
                    .add(like(audit_logs::Column::Target)),
            );
        }
        if let Some(action) = params.action.as_deref().filter(|a| !a.is_empty()) {
            condition = condition.add(if action.contains('.') {
                audit_logs::Column::Action.eq(action)
            } else {
                audit_logs::Column::Action.starts_with(format!("{action}."))
            });
        }
        if let Some(from) = params.from {
            condition = condition.add(audit_logs::Column::CreatedAt.gte(from));
        }
        if let Some(to) = params.to {
            condition = condition.add(audit_logs::Column::CreatedAt.lt(to));
        }
        let pagination = PaginationQuery {
            page_size: params.page_size.unwrap_or(20).clamp(1, MAX_PAGE_SIZE),
            page: std::cmp::max(params.page.unwrap_or(1), 1),
        };
        let select = Entity::find().order_by_desc(audit_logs::Column::Id);
        query::paginate(db, select, Some(condition), &pagination).await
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

use loco_rs::model::ModelResult;
