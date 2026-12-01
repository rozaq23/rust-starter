use std::collections::BTreeSet;

use async_trait::async_trait;
use chrono::{offset::Local, Duration, Utc};
use loco_rs::{auth::jwt, hash, prelude::*};
use sea_orm::{
    sea_query::{Expr, ExprTrait, Func},
    JoinType, LoaderTrait, RelationTrait,
};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use totp_rs::{Builder, Secret, Totp};
use uuid::Uuid;

pub use super::_entities::users::{self, ActiveModel, Entity, Model};
use super::{_entities::user_roles, roles, sessions};

/// Number of one-time recovery codes issued when 2FA is enabled.
const RECOVERY_CODE_COUNT: usize = 10;
const MAX_PAGE_SIZE: u64 = 100;

pub const MAGIC_LINK_LENGTH: i8 = 32;
pub const MAGIC_LINK_EXPIRATION_MIN: i8 = 5;
pub const RESET_TOKEN_EXPIRATION_MIN: i64 = 30;
/// How long an invitation link stays valid.
pub const INVITE_VALID_DAYS: i64 = 7;
/// A new reset email is not sent within this many seconds of the previous one.
const RESET_RESEND_SECONDS: i64 = 60;

#[derive(Debug, Deserialize, Serialize)]
pub struct LoginParams {
    pub email: String,
    pub password: String,
}

#[derive(Debug, Deserialize, Serialize)]
pub struct RegisterParams {
    pub email: String,
    pub password: String,
    pub name: String,
}

/// Query of `GET /api/internal/users`. `banned=true` lists deactivated users.
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListParams {
    pub page: Option<u64>,
    pub page_size: Option<u64>,
    pub search: Option<String>,
    /// Public id (`pid`) of a role.
    pub role_id: Option<Uuid>,
    pub banned: Option<bool>,
    /// `true` lists only archived users; otherwise archived users are left out.
    #[serde(default)]
    pub archived: bool,
}

/// Body of `POST /api/internal/users` (an admin creating an account).
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateParams {
    pub email: String,
    pub password: String,
    pub name: Option<String>,
}

/// Query of `GET /api/v1/users`. Every filter is optional.
#[derive(Debug, Default, Deserialize)]
pub struct PublicListParams {
    /// Changed at or after this moment (RFC 3339).
    pub updated_since: Option<DateTimeWithTimeZone>,
    pub active: Option<bool>,
    pub archived: Option<bool>,
    pub invite_pending: Option<bool>,
    /// Exact address, any case.
    pub email: Option<String>,
    pub page: Option<u64>,
    pub per_page: Option<u64>,
}

impl PublicListParams {
    #[must_use]
    pub fn page(&self) -> u64 {
        std::cmp::max(self.page.unwrap_or(1), 1)
    }

    #[must_use]
    pub fn per_page(&self) -> u64 {
        self.per_page.unwrap_or(100).clamp(1, 500)
    }
}

/// What a user may do, resolved from their active roles.
#[derive(Debug, Default)]
pub struct Permissions {
    pub super_admin: bool,
    keys: BTreeSet<String>,
}

impl Permissions {
    #[must_use]
    pub fn can(&self, key: &str) -> bool {
        self.super_admin || self.keys.contains(key)
    }

    /// Every granted key; a super admin is expanded to the whole catalog.
    #[must_use]
    pub fn keys(&self) -> Vec<String> {
        if self.super_admin {
            roles::PERMISSIONS
                .iter()
                .map(|(k, _)| (*k).to_string())
                .collect()
        } else {
            self.keys.iter().cloned().collect()
        }
    }
}

fn totp(secret_base32: &str, issuer: &str, account: &str) -> ModelResult<Totp> {
    let secret = Secret::try_from_base32(secret_base32).map_err(|e| ModelError::Any(e.into()))?;
    Builder::new()
        .with_secret(secret)
        .with_skew(1)
        .with_issuer(Some(issuer))
        .with_account_name(account)
        .build()
        .map_err(|e| ModelError::Any(e.into()))
}

#[derive(Debug, Validate, Deserialize)]
pub struct Validator {
    #[validate(length(min = 2, message = "Name must be at least 2 characters long."))]
    pub name: String,
    #[validate(email(message = "invalid email"))]
    pub email: String,
}

impl Validatable for ActiveModel {
    fn validator(&self) -> Box<dyn Validate> {
        Box::new(Validator {
            name: self.name.as_ref().to_owned(),
            email: self.email.as_ref().to_owned(),
        })
    }
}

#[async_trait::async_trait]
impl ActiveModelBehavior for super::_entities::users::ActiveModel {
    async fn before_save<C>(self, _db: &C, insert: bool) -> Result<Self, DbErr>
    where
        C: ConnectionTrait,
    {
        self.validate()?;
        if insert {
            let mut this = self;
            this.pid = ActiveValue::Set(Uuid::new_v4());
            this.api_key = ActiveValue::Set(format!("lo-{}", Uuid::new_v4()));
            Ok(this)
        } else if self.updated_at.is_unchanged() {
            let mut this = self;
            this.updated_at = ActiveValue::Set(Utc::now().into());
            Ok(this)
        } else {
            Ok(self)
        }
    }
}

#[async_trait]
impl Authenticable for Model {
    async fn find_by_api_key(db: &DatabaseConnection, api_key: &str) -> ModelResult<Self> {
        Self::find_by_api_key(db, api_key).await
    }

    async fn find_by_claims_key(db: &DatabaseConnection, claims_key: &str) -> ModelResult<Self> {
        Self::find_by_pid(db, claims_key).await
    }
}

impl Model {
    /// finds a user by the provided email
    ///
    /// # Errors
    ///
    /// When could not find user by the given token or DB query error
    pub async fn find_by_email(db: &DatabaseConnection, email: &str) -> ModelResult<Self> {
        let user = users::Entity::find()
            .filter(
                model::query::condition()
                    .eq(users::Column::Email, email)
                    .build(),
            )
            .one(db)
            .await?;
        user.ok_or_else(|| ModelError::EntityNotFound)
    }

    /// finds a user by the provided verification token
    ///
    /// # Errors
    ///
    /// When could not find user by the given token or DB query error
    pub async fn find_by_verification_token(
        db: &DatabaseConnection,
        token: &str,
    ) -> ModelResult<Self> {
        let user = users::Entity::find()
            .filter(
                model::query::condition()
                    .eq(users::Column::EmailVerificationToken, token)
                    .build(),
            )
            .one(db)
            .await?;
        user.ok_or_else(|| ModelError::EntityNotFound)
    }

    /// finds a user by the magic token and verify and token expiration
    ///
    /// # Errors
    ///
    /// When could not find user by the given token or DB query error ot token expired
    pub async fn find_by_magic_token(db: &DatabaseConnection, token: &str) -> ModelResult<Self> {
        let user = users::Entity::find()
            .filter(
                query::condition()
                    .eq(users::Column::MagicLinkToken, token)
                    .build(),
            )
            .one(db)
            .await?;

        let user = user.ok_or_else(|| ModelError::EntityNotFound)?;
        if let Some(expired_at) = user.magic_link_expiration {
            if expired_at >= Local::now() {
                Ok(user)
            } else {
                tracing::debug!(
                    user_pid = user.pid.to_string(),
                    token_expiration = expired_at.to_string(),
                    "magic token expired for the user."
                );
                Err(ModelError::msg("magic token expired"))
            }
        } else {
            tracing::error!(
                user_pid = user.pid.to_string(),
                "magic link expiration time not exists"
            );
            Err(ModelError::msg("expiration token not exists"))
        }
    }

    /// finds a user by the provided reset token
    ///
    /// # Errors
    ///
    /// When could not find user by the given token or DB query error
    pub async fn find_by_reset_token(db: &DatabaseConnection, token: &str) -> ModelResult<Self> {
        let user = users::Entity::find()
            .filter(
                model::query::condition()
                    .eq(users::Column::ResetToken, token)
                    .build(),
            )
            .one(db)
            .await?;

        let user = user.ok_or_else(|| ModelError::EntityNotFound)?;
        if let Some(sent_at) = user.reset_sent_at {
            if sent_at + Duration::minutes(RESET_TOKEN_EXPIRATION_MIN) >= Local::now() {
                Ok(user)
            } else {
                tracing::debug!(
                    user_pid = user.pid.to_string(),
                    "reset token expired for the user."
                );
                Err(ModelError::msg("reset token expired"))
            }
        } else {
            tracing::error!(
                user_pid = user.pid.to_string(),
                "reset token sent time does not exist"
            );
            Err(ModelError::msg("reset token sent time not exists"))
        }
    }

    /// finds a user by the provided pid
    ///
    /// # Errors
    ///
    /// When could not find user  or DB query error
    pub async fn find_by_pid(db: &DatabaseConnection, pid: &str) -> ModelResult<Self> {
        let parse_uuid = Uuid::parse_str(pid).map_err(|e| ModelError::Any(e.into()))?;
        let user = users::Entity::find()
            .filter(
                model::query::condition()
                    .eq(users::Column::Pid, parse_uuid)
                    .build(),
            )
            .one(db)
            .await?;
        user.ok_or_else(|| ModelError::EntityNotFound)
    }

    /// finds a user by the provided api key
    ///
    /// # Errors
    ///
    /// When could not find user by the given token or DB query error
    pub async fn find_by_api_key(db: &DatabaseConnection, api_key: &str) -> ModelResult<Self> {
        let user = users::Entity::find()
            .filter(
                model::query::condition()
                    .eq(users::Column::ApiKey, api_key)
                    .build(),
            )
            .one(db)
            .await?;
        user.ok_or_else(|| ModelError::EntityNotFound)
    }

    /// Verifies whether the provided plain password matches the hashed password
    ///
    /// # Errors
    ///
    /// when could not verify password
    #[must_use]
    pub fn verify_password(&self, password: &str) -> bool {
        hash::verify_password(password, &self.password)
    }

    /// Asynchronously creates a user with a password and saves it to the
    /// database.
    ///
    /// # Errors
    ///
    /// When could not save the user into the DB
    pub async fn create_with_password(
        db: &DatabaseConnection,
        params: &RegisterParams,
    ) -> ModelResult<Self> {
        let txn = db.begin().await?;

        if users::Entity::find()
            .filter(
                model::query::condition()
                    .eq(users::Column::Email, &params.email)
                    .build(),
            )
            .one(&txn)
            .await?
            .is_some()
        {
            return Err(ModelError::EntityAlreadyExists {});
        }

        let password_hash =
            hash::hash_password(&params.password).map_err(|e| ModelError::Any(e.into()))?;
        let user = users::ActiveModel {
            email: ActiveValue::set(params.email.clone()),
            password: ActiveValue::set(password_hash),
            name: ActiveValue::set(params.name.clone()),
            ..Default::default()
        };
        // Validate here so bad input is a 400 (a failure inside `before_save` surfaces as a 500).
        user.validate()?;
        let user = user.insert(&txn).await?;

        txn.commit().await?;

        Ok(user)
    }

    /// Creates a JWT
    ///
    /// # Errors
    ///
    /// when could not convert user claims to jwt token
    pub fn generate_jwt(&self, secret: &str, expiration: u64) -> ModelResult<String> {
        self.generate_jwt_with(secret, expiration, Map::new())
    }

    /// Creates a JWT carrying extra claims (`sid` = session, `imp` = impersonator).
    ///
    /// # Errors
    ///
    /// when could not convert user claims to jwt token
    pub fn generate_jwt_with(
        &self,
        secret: &str,
        expiration: u64,
        claims: Map<String, Value>,
    ) -> ModelResult<String> {
        jwt::JWT::new(secret)
            .generate_token(expiration, self.pid.to_string(), claims)
            .map_err(ModelError::from)
    }

    /// The name shown in the UI.
    #[must_use]
    pub fn shown_name(&self) -> &str {
        self.display_name.as_deref().unwrap_or(&self.name)
    }

    /// Roles assigned to this user.
    ///
    /// # Errors
    /// DB query error.
    pub async fn roles(&self, db: &DatabaseConnection) -> ModelResult<Vec<roles::Model>> {
        Ok(self
            .find_related(roles::Entity)
            .order_by_asc(roles::roles::Column::Id)
            .all(db)
            .await?)
    }

    /// Permissions granted by the user's active roles.
    ///
    /// # Errors
    /// DB query error.
    pub async fn permissions(&self, db: &DatabaseConnection) -> ModelResult<Permissions> {
        let mut permissions = Permissions::default();
        for role in self.roles(db).await?.into_iter().filter(|r| r.is_active) {
            for key in role.permission_keys() {
                if key == roles::WILDCARD {
                    permissions.super_admin = true;
                } else {
                    permissions.keys.insert(key);
                }
            }
        }
        Ok(permissions)
    }

    /// One page of users with their roles, plus the total matching count.
    ///
    /// # Errors
    /// DB query error.
    pub async fn list(
        db: &DatabaseConnection,
        params: &ListParams,
    ) -> ModelResult<(Vec<(Self, Vec<roles::Model>)>, u64)> {
        let mut query = Entity::find().order_by_asc(users::Column::Id);
        if let Some(search) = params
            .search
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            // LOWER(..) LIKE: case-insensitive on Postgres too (plain LIKE is case-sensitive there).
            let pattern = format!("%{}%", search.to_lowercase());
            let matches = |col: users::Column| {
                Expr::expr(Func::lower(Expr::col((users::Entity, col)))).like(pattern.as_str())
            };
            query = query.filter(
                Condition::any()
                    .add(matches(users::Column::Name))
                    .add(matches(users::Column::DisplayName))
                    .add(matches(users::Column::Email)),
            );
        }
        if let Some(banned) = params.banned {
            query = query.filter(users::Column::IsActive.eq(!banned));
        }
        query = if params.archived {
            query.filter(users::Column::DeletedAt.is_not_null())
        } else {
            query.filter(users::Column::DeletedAt.is_null())
        };
        if let Some(role_id) = params.role_id {
            query = query
                .inner_join(user_roles::Entity)
                .join(JoinType::InnerJoin, user_roles::Relation::Roles.def())
                .filter(roles::roles::Column::Pid.eq(role_id));
        }
        let page_size = params.page_size.unwrap_or(20).clamp(1, MAX_PAGE_SIZE);
        let page = std::cmp::max(params.page.unwrap_or(1), 1);
        let paginator = query.paginate(db, page_size);
        let total = paginator.num_items().await?;
        let users = paginator.fetch_page(page - 1).await?;
        let roles = users.load_many(roles::Entity, db).await?;
        Ok((users.into_iter().zip(roles).collect(), total))
    }

    /// One page for `/api/v1/users`, archived users included, ordered by `(updated_at, id)` so
    /// a client can page through changes since its last sync; plus the total matching count.
    ///
    /// # Errors
    /// DB query error.
    pub async fn public_list(
        db: &DatabaseConnection,
        params: &PublicListParams,
    ) -> ModelResult<(Vec<(Self, Vec<roles::Model>)>, u64)> {
        let mut query = Entity::find()
            .order_by_asc(users::Column::UpdatedAt)
            .order_by_asc(users::Column::Id);
        if let Some(since) = params.updated_since {
            // Stored in UTC; comparing in UTC keeps SQLite's text timestamps in order.
            let since: DateTimeWithTimeZone = since.with_timezone(&Utc).into();
            query = query.filter(users::Column::UpdatedAt.gte(since));
        }
        if let Some(active) = params.active {
            query = query.filter(users::Column::IsActive.eq(active));
        }
        if let Some(archived) = params.archived {
            query = query.filter(if archived {
                users::Column::DeletedAt.is_not_null()
            } else {
                users::Column::DeletedAt.is_null()
            });
        }
        if let Some(pending) = params.invite_pending {
            let is_pending = Condition::all()
                .add(users::Column::EmailVerificationToken.is_not_null())
                .add(users::Column::EmailVerifiedAt.is_null());
            query = query.filter(if pending {
                is_pending
            } else {
                is_pending.not()
            });
        }
        if let Some(email) = params.email.as_deref().map(str::trim) {
            query = query.filter(
                Expr::expr(Func::lower(Expr::col((
                    users::Entity,
                    users::Column::Email,
                ))))
                .eq(email.to_lowercase()),
            );
        }
        let paginator = query.paginate(db, params.per_page());
        let total = paginator.num_items().await?;
        let users = paginator.fetch_page(params.page() - 1).await?;
        let roles = users.load_many(roles::Entity, db).await?;
        Ok((users.into_iter().zip(roles).collect(), total))
    }

    /// Activate or deactivate; deactivating also ends every session of the user. Shared by the
    /// SPA's endpoint and `/api/v1`, which each keep their own checks.
    ///
    /// # Errors
    /// DB error.
    pub async fn set_status(self, db: &DatabaseConnection, active: bool) -> ModelResult<Self> {
        let user = self.into_active_model().set_active(db, active).await?;
        if !active {
            sessions::Model::revoke_all_for_user(db, user.id, None).await?;
        }
        Ok(user)
    }

    /// Tell the team (Notifikasi › Aturan) that this account was activated or deactivated;
    /// `by` says who did it. The user is not told: a deactivated account cannot read it.
    ///
    /// # Errors
    /// DB error or the job queue is unreachable.
    pub async fn announce_status(&self, ctx: &AppContext, by: &str) -> loco_rs::Result<()> {
        let (key, title, verb) = if self.is_active {
            (
                "core.iam.users.activated",
                "Pengguna diaktifkan kembali",
                "diaktifkan kembali",
            )
        } else {
            (
                "core.iam.users.deactivated",
                "Pengguna dinonaktifkan",
                "dinonaktifkan",
            )
        };
        let body = format!("{} ({}) {verb} oleh {by}.", self.name, self.email);
        super::notifications::emit(
            ctx,
            key,
            &super::notifications::Message {
                title,
                body: Some(&body),
                url: Some("/core/users"),
            },
            None,
        )
        .await
    }

    /// Marks these users changed (their roles changed), for `/api/v1` syncs.
    ///
    /// # Errors
    /// DB error.
    pub async fn touch<C: ConnectionTrait>(db: &C, ids: Vec<i64>) -> ModelResult<()> {
        Entity::update_many()
            .col_expr(
                users::Column::UpdatedAt,
                Expr::value(DateTimeWithTimeZone::from(Utc::now())),
            )
            .filter(users::Column::Id.is_in(ids))
            .exec(db)
            .await?;
        Ok(())
    }

    /// `(total, active)` user counts.
    ///
    /// # Errors
    /// DB query error.
    /// `(total, active, archived)` user counts; total and active leave archived users out.
    pub async fn counts(db: &DatabaseConnection) -> ModelResult<(u64, u64, u64)> {
        let live = || Entity::find().filter(users::Column::DeletedAt.is_null());
        let total = live().count(db).await?;
        let active = live()
            .filter(users::Column::IsActive.eq(true))
            .count(db)
            .await?;
        let archived = Entity::find()
            .filter(users::Column::DeletedAt.is_not_null())
            .count(db)
            .await?;
        Ok((total, active, archived))
    }

    /// Archived (soft-deleted): hidden from lists, cannot sign in, can be restored.
    #[must_use]
    pub fn is_archived(&self) -> bool {
        self.deleted_at.is_some()
    }

    /// May open a session: active and not archived.
    #[must_use]
    pub fn can_sign_in(&self) -> bool {
        self.is_active && !self.is_archived()
    }

    /// Invited by an admin and has not set a password yet.
    #[must_use]
    pub fn invite_pending(&self) -> bool {
        self.email_verification_token.is_some() && self.email_verified_at.is_none()
    }

    /// A reset email went out less than a minute ago (do not send another).
    #[must_use]
    pub fn reset_recently_sent(&self) -> bool {
        self.reset_sent_at
            .is_some_and(|at| at + Duration::seconds(RESET_RESEND_SECONDS) > Local::now())
    }

    /// The pending invitation behind a link token, if still valid.
    ///
    /// # Errors
    /// `EntityNotFound` for an unknown, used or expired token.
    pub async fn find_by_invite_token(db: &DatabaseConnection, token: &str) -> ModelResult<Self> {
        let user = Self::find_by_verification_token(db, token).await?;
        let fresh = user
            .email_verification_sent_at
            .is_some_and(|at| at + Duration::days(INVITE_VALID_DAYS) >= Local::now());
        if user.invite_pending() && fresh && !user.is_archived() {
            Ok(user)
        } else {
            Err(ModelError::EntityNotFound)
        }
    }

    /// An admin invites someone: the account gets an unusable random password and the
    /// default role; the person sets a real password through the emailed link.
    ///
    /// # Errors
    /// `EntityAlreadyExists` for a taken email, `Validation` for bad input.
    pub async fn create_invited(
        db: &DatabaseConnection,
        email: &str,
        name: &str,
    ) -> ModelResult<Self> {
        let user = Self::create_by_admin(
            db,
            &CreateParams {
                email: email.to_string(),
                password: hash::random_string(48),
                name: Some(name.to_string()),
            },
        )
        .await?;
        user.into_active_model()
            .set_email_verification_sent(db)
            .await
    }

    /// An admin creates an account; it gets the default role.
    ///
    /// # Errors
    /// `EntityAlreadyExists` for a taken email, `Validation` for bad input.
    pub async fn create_by_admin(
        db: &DatabaseConnection,
        params: &CreateParams,
    ) -> ModelResult<Self> {
        let name = params
            .name
            .clone()
            .filter(|n| !n.trim().is_empty())
            .unwrap_or_else(|| {
                params
                    .email
                    .split('@')
                    .next()
                    .unwrap_or_default()
                    .to_string()
            });
        let user = Self::create_with_password(
            db,
            &RegisterParams {
                email: params.email.clone(),
                password: params.password.clone(),
                name,
            },
        )
        .await?;
        let default_role = roles::Model::find_by_key(db, roles::DEFAULT_ROLE).await?;
        user.set_roles(db, &[default_role.id]).await?;
        Ok(user)
    }

    /// Replace the user's roles.
    ///
    /// # Errors
    /// `EntityNotFound` when a role id does not exist, DB errors.
    pub async fn set_roles(&self, db: &DatabaseConnection, role_ids: &[i64]) -> ModelResult<()> {
        let txn = db.begin().await?;
        let found = roles::Entity::find()
            .filter(roles::roles::Column::Id.is_in(role_ids.iter().copied()))
            .count(&txn)
            .await?;
        if found != role_ids.iter().collect::<BTreeSet<_>>().len() as u64 {
            return Err(ModelError::EntityNotFound);
        }
        user_roles::Entity::delete_many()
            .filter(user_roles::Column::UserId.eq(self.id))
            .exec(&txn)
            .await?;
        for role_id in role_ids.iter().collect::<BTreeSet<_>>() {
            user_roles::ActiveModel {
                user_id: ActiveValue::set(self.id),
                role_id: ActiveValue::set(*role_id),
                ..Default::default()
            }
            .insert(&txn)
            .await?;
        }
        Self::touch(&txn, vec![self.id]).await?;
        txn.commit().await?;
        Ok(())
    }

    #[must_use]
    pub fn mfa_enabled(&self) -> bool {
        self.mfa_enabled_at.is_some()
    }

    /// `otpauth://` URI of the (pending or enabled) 2FA secret, for the QR code.
    ///
    /// # Errors
    /// When the user has no 2FA secret.
    pub fn mfa_otpauth_uri(&self, issuer: &str) -> ModelResult<String> {
        let secret = self
            .mfa_secret
            .as_deref()
            .ok_or(ModelError::EntityNotFound)?;
        totp(secret, issuer, &self.email)?
            .to_url()
            .map_err(|e| ModelError::Any(e.into()))
    }

    /// Whether `code` is the current TOTP code of the user's 2FA secret.
    #[must_use]
    pub fn verify_totp(&self, issuer: &str, code: &str) -> bool {
        self.mfa_secret.as_deref().is_some_and(|secret| {
            totp(secret, issuer, &self.email).is_ok_and(|t| t.check_current(code.trim()).is_some())
        })
    }
}

impl ActiveModel {
    /// Sets the email verification information for the user and
    /// updates it in the database.
    ///
    /// This method is used to record the timestamp when the email verification
    /// was sent and generate a unique verification token for the user.
    ///
    /// # Errors
    ///
    /// when has DB query error
    pub async fn set_email_verification_sent(
        mut self,
        db: &DatabaseConnection,
    ) -> ModelResult<Model> {
        self.email_verification_sent_at = ActiveValue::set(Some(Local::now().into()));
        self.email_verification_token = ActiveValue::Set(Some(Uuid::new_v4().to_string()));
        self.update(db).await.map_err(ModelError::from)
    }

    /// Sets the information for a reset password request,
    /// generates a unique reset password token, and updates it in the
    /// database.
    ///
    /// This method records the timestamp when the reset password token is sent
    /// and generates a unique token for the user.
    ///
    /// # Arguments
    ///
    /// # Errors
    ///
    /// when has DB query error
    pub async fn set_forgot_password_sent(mut self, db: &DatabaseConnection) -> ModelResult<Model> {
        self.reset_sent_at = ActiveValue::set(Some(Local::now().into()));
        self.reset_token = ActiveValue::Set(Some(Uuid::new_v4().to_string()));
        self.update(db).await.map_err(ModelError::from)
    }

    /// Records the verification time when a user verifies their
    /// email and updates it in the database.
    ///
    /// This method sets the timestamp when the user successfully verifies their
    /// email.
    ///
    /// # Errors
    ///
    /// when has DB query error
    pub async fn verified(mut self, db: &DatabaseConnection) -> ModelResult<Model> {
        self.email_verified_at = ActiveValue::set(Some(Local::now().into()));
        // Invalidate the verification token so it cannot be replayed after use.
        self.email_verification_token = ActiveValue::Set(None);
        self.update(db).await.map_err(ModelError::from)
    }

    /// Resets the current user password with a new password and
    /// updates it in the database.
    ///
    /// This method hashes the provided password and sets it as the new password
    /// for the user.
    ///
    /// # Errors
    ///
    /// when has DB query error or could not hashed the given password
    pub async fn reset_password(
        mut self,
        db: &DatabaseConnection,
        password: &str,
    ) -> ModelResult<Model> {
        self.password =
            ActiveValue::set(hash::hash_password(password).map_err(|e| ModelError::Any(e.into()))?);
        self.reset_token = ActiveValue::Set(None);
        self.reset_sent_at = ActiveValue::Set(None);
        self.update(db).await.map_err(ModelError::from)
    }

    /// Creates a magic link token for passwordless authentication.
    ///
    /// Generates a random token with a specified length and sets an expiration time
    /// for the magic link. This method is used to initiate the magic link authentication flow.
    ///
    /// # Errors
    /// - Returns an error if database update fails
    pub async fn create_magic_link(mut self, db: &DatabaseConnection) -> ModelResult<Model> {
        let random_str = hash::random_string(MAGIC_LINK_LENGTH as usize);
        let expired = Local::now() + Duration::minutes(MAGIC_LINK_EXPIRATION_MIN.into());

        self.magic_link_token = ActiveValue::set(Some(random_str));
        self.magic_link_expiration = ActiveValue::set(Some(expired.into()));
        self.update(db).await.map_err(ModelError::from)
    }

    /// Verifies and invalidates the magic link after successful authentication.
    ///
    /// Clears the magic link token and expiration time after the user has
    /// successfully authenticated using the magic link.
    ///
    /// # Errors
    /// - Returns an error if database update fails
    pub async fn clear_magic_link(mut self, db: &DatabaseConnection) -> ModelResult<Model> {
        self.magic_link_token = ActiveValue::set(None);
        self.magic_link_expiration = ActiveValue::set(None);
        self.update(db).await.map_err(ModelError::from)
    }

    /// # Errors
    /// DB error.
    pub async fn archive(mut self, db: &DatabaseConnection) -> ModelResult<Model> {
        self.deleted_at = ActiveValue::set(Some(Utc::now().into()));
        Ok(self.update(db).await?)
    }

    /// # Errors
    /// DB error.
    pub async fn restore(mut self, db: &DatabaseConnection) -> ModelResult<Model> {
        self.deleted_at = ActiveValue::set(None);
        Ok(self.update(db).await?)
    }

    /// # Errors
    /// DB error.
    pub async fn set_active(mut self, db: &DatabaseConnection, active: bool) -> ModelResult<Model> {
        self.is_active = ActiveValue::set(active);
        Ok(self.update(db).await?)
    }

    /// # Errors
    /// `Validation` for a too-short name, DB error.
    pub async fn update_profile(
        mut self,
        db: &DatabaseConnection,
        name: String,
        display_name: Option<String>,
    ) -> ModelResult<Model> {
        self.name = ActiveValue::set(name);
        self.display_name = ActiveValue::set(display_name.filter(|d| !d.trim().is_empty()));
        self.validate()?;
        Ok(self.update(db).await?)
    }

    /// Save the WhatsApp number and Telegram chat id (already normalized).
    ///
    /// # Errors
    /// DB error.
    pub async fn set_contacts(
        mut self,
        db: &DatabaseConnection,
        whatsapp_number: Option<String>,
        telegram_chat_id: Option<String>,
    ) -> ModelResult<Model> {
        self.whatsapp_number = ActiveValue::set(whatsapp_number);
        self.telegram_chat_id = ActiveValue::set(telegram_chat_id);
        Ok(self.update(db).await?)
    }

    /// # Errors
    /// DB error.
    pub async fn set_avatar_key(
        mut self,
        db: &DatabaseConnection,
        key: Option<String>,
    ) -> ModelResult<Model> {
        self.avatar_key = ActiveValue::set(key);
        Ok(self.update(db).await?)
    }

    /// Start 2FA enrollment with a fresh secret; 2FA stays off until confirmed.
    ///
    /// # Errors
    /// DB error.
    pub async fn begin_mfa_enrollment(mut self, db: &DatabaseConnection) -> ModelResult<Model> {
        let secret = Secret::from(hash::random_string(32).as_bytes()).to_base32();
        self.mfa_secret = ActiveValue::set(Some(secret));
        self.mfa_enabled_at = ActiveValue::set(None);
        self.mfa_recovery_codes = ActiveValue::set(None);
        Ok(self.update(db).await?)
    }

    /// Turn 2FA on; returns the plain recovery codes (shown once, stored hashed).
    ///
    /// # Errors
    /// DB or hashing error.
    pub async fn enable_mfa(
        mut self,
        db: &DatabaseConnection,
    ) -> ModelResult<(Model, Vec<String>)> {
        let codes: Vec<String> = (0..RECOVERY_CODE_COUNT)
            .map(|_| hash::random_string(10).to_lowercase())
            .collect();
        let hashed = codes
            .iter()
            .map(|c| hash::hash_password(c).map_err(|e| ModelError::Any(e.into())))
            .collect::<ModelResult<Vec<_>>>()?;
        self.mfa_enabled_at = ActiveValue::set(Some(Utc::now().into()));
        self.mfa_recovery_codes = ActiveValue::set(Some(serde_json::json!(hashed)));
        Ok((self.update(db).await?, codes))
    }

    /// # Errors
    /// DB error.
    pub async fn disable_mfa(mut self, db: &DatabaseConnection) -> ModelResult<Model> {
        self.mfa_secret = ActiveValue::set(None);
        self.mfa_enabled_at = ActiveValue::set(None);
        self.mfa_recovery_codes = ActiveValue::set(None);
        Ok(self.update(db).await?)
    }

    /// Use up a recovery code. `Ok(true)` when it matched (and is now gone).
    ///
    /// # Errors
    /// DB error.
    pub async fn consume_recovery_code(
        mut self,
        db: &DatabaseConnection,
        code: &str,
    ) -> ModelResult<bool> {
        let code = code.trim().to_lowercase();
        let mut hashes: Vec<String> = self
            .mfa_recovery_codes
            .as_ref()
            .clone()
            .and_then(|v| serde_json::from_value(v).ok())
            .unwrap_or_default();
        let Some(pos) = hashes.iter().position(|h| hash::verify_password(&code, h)) else {
            return Ok(false);
        };
        hashes.remove(pos);
        self.mfa_recovery_codes = ActiveValue::set(Some(serde_json::json!(hashes)));
        self.update(db).await?;
        Ok(true)
    }
}

/// A WhatsApp number in international form, digits only (`6281234567890`).
/// Spaces, dashes and a leading `+` are dropped; empty means "none".
///
/// # Errors
/// A message for the user.
pub fn normalize_whatsapp(input: &str) -> Result<Option<String>, &'static str> {
    let digits: String = input
        .trim()
        .trim_start_matches('+')
        .chars()
        .filter(|c| !matches!(c, ' ' | '-' | '.' | '(' | ')'))
        .collect();
    if digits.is_empty() {
        return Ok(None);
    }
    if !digits.chars().all(|c| c.is_ascii_digit()) || !(8..=15).contains(&digits.len()) {
        return Err("Nomor WhatsApp harus 8–15 digit.");
    }
    if digits.starts_with('0') {
        return Err("Tulis nomor WhatsApp dengan kode negara, mis. 6281234567890.");
    }
    Ok(Some(digits))
}

/// A Telegram chat id (`123456789`, or `-100…` for a group); empty means "none".
///
/// # Errors
/// A message for the user.
pub fn normalize_telegram_chat_id(input: &str) -> Result<Option<String>, &'static str> {
    let id = input.trim();
    if id.is_empty() {
        return Ok(None);
    }
    let digits = id.strip_prefix('-').unwrap_or(id);
    if digits.is_empty() || digits.len() > 20 || !digits.chars().all(|c| c.is_ascii_digit()) {
        return Err("Chat ID Telegram berupa angka, mis. 123456789.");
    }
    Ok(Some(id.to_string()))
}

#[cfg(test)]
mod contact_tests {
    use super::*;

    #[test]
    fn whatsapp_numbers_are_normalized() {
        assert_eq!(
            normalize_whatsapp(" +62 812-3456-7890 "),
            Ok(Some("6281234567890".into()))
        );
        assert_eq!(normalize_whatsapp(""), Ok(None));
        assert!(normalize_whatsapp("081234567890").is_err());
        assert!(normalize_whatsapp("62abc").is_err());
    }

    #[test]
    fn telegram_chat_ids_are_numbers() {
        assert_eq!(
            normalize_telegram_chat_id("-1001234"),
            Ok(Some("-1001234".into()))
        );
        assert_eq!(normalize_telegram_chat_id(" "), Ok(None));
        assert!(normalize_telegram_chat_id("@someone").is_err());
    }
}
