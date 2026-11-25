use chrono::{Duration, Utc};
use loco_rs::{hash, prelude::*};

pub use super::_entities::sessions::{self, ActiveModel, Entity, Model};

/// Length of the random part of a refresh token.
const SECRET_LENGTH: usize = 48;

/// A refresh token is `<session pid>.<secret>`; only a hash of the secret is stored,
/// so a leaked database does not leak usable tokens.
fn split_token(token: &str) -> Option<(Uuid, &str)> {
    let (pid, secret) = token.split_once('.')?;
    Some((Uuid::parse_str(pid).ok()?, secret))
}

fn new_secret() -> ModelResult<(String, String)> {
    let secret = hash::random_string(SECRET_LENGTH);
    let hashed = hash::hash_password(&secret).map_err(|e| ModelError::Any(e.into()))?;
    Ok((secret, hashed))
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

impl Model {
    /// Not revoked and not expired.
    #[must_use]
    pub fn is_live(&self) -> bool {
        self.revoked_at.is_none() && self.expires_at > Utc::now()
    }

    /// Start a session for a user; returns it together with the refresh token to hand out.
    ///
    /// # Errors
    /// DB or hashing error.
    pub async fn start(
        db: &DatabaseConnection,
        user_id: i64,
        ip_address: Option<String>,
        user_agent: Option<String>,
        ttl_days: i64,
    ) -> ModelResult<(Self, String)> {
        let (secret, token_hash) = new_secret()?;
        let now = Utc::now();
        let session = ActiveModel {
            user_id: ActiveValue::set(user_id),
            token_hash: ActiveValue::set(token_hash),
            ip_address: ActiveValue::set(ip_address),
            user_agent: ActiveValue::set(user_agent),
            last_seen_at: ActiveValue::set(now.into()),
            expires_at: ActiveValue::set((now + Duration::days(ttl_days)).into()),
            ..Default::default()
        }
        .insert(db)
        .await?;
        let token = format!("{}.{secret}", session.pid);
        Ok((session, token))
    }

    /// The live session a refresh token belongs to.
    ///
    /// # Errors
    /// `EntityNotFound` for a malformed, unknown, revoked, expired or forged token.
    pub async fn find_by_token(db: &DatabaseConnection, token: &str) -> ModelResult<Self> {
        let (pid, secret) = split_token(token).ok_or(ModelError::EntityNotFound)?;
        let session = Self::find_by_pid(db, &pid).await?;
        if session.is_live() && hash::verify_password(secret, &session.token_hash) {
            Ok(session)
        } else {
            Err(ModelError::EntityNotFound)
        }
    }

    /// # Errors
    /// `EntityNotFound` when no session has this pid.
    pub async fn find_by_pid(db: &DatabaseConnection, pid: &Uuid) -> ModelResult<Self> {
        Entity::find()
            .filter(sessions::Column::Pid.eq(*pid))
            .one(db)
            .await?
            .ok_or(ModelError::EntityNotFound)
    }

    /// Live sessions of a user, most recently used first.
    ///
    /// # Errors
    /// DB query error.
    pub async fn live_for_user(db: &DatabaseConnection, user_id: i64) -> ModelResult<Vec<Self>> {
        Ok(Entity::find()
            .filter(sessions::Column::UserId.eq(user_id))
            .filter(sessions::Column::RevokedAt.is_null())
            .filter(sessions::Column::ExpiresAt.gt(Utc::now()))
            .order_by_desc(sessions::Column::LastSeenAt)
            .all(db)
            .await?)
    }

    /// Revoke every live session of a user, optionally keeping one.
    ///
    /// # Errors
    /// DB query error.
    pub async fn revoke_all_for_user(
        db: &DatabaseConnection,
        user_id: i64,
        keep: Option<i64>,
    ) -> ModelResult<()> {
        let mut query = Entity::update_many()
            .col_expr(sessions::Column::RevokedAt, Expr::value(Utc::now()))
            .filter(sessions::Column::UserId.eq(user_id))
            .filter(sessions::Column::RevokedAt.is_null());
        if let Some(id) = keep {
            query = query.filter(sessions::Column::Id.ne(id));
        }
        query.exec(db).await?;
        Ok(())
    }
}

impl ActiveModel {
    /// Rotate the refresh token (each token is single-use) and extend the session.
    ///
    /// # Errors
    /// DB or hashing error.
    pub async fn rotate(
        mut self,
        db: &DatabaseConnection,
        ttl_days: i64,
    ) -> ModelResult<(Model, String)> {
        let (secret, token_hash) = new_secret()?;
        let now = Utc::now();
        self.token_hash = ActiveValue::set(token_hash);
        self.last_seen_at = ActiveValue::set(now.into());
        self.expires_at = ActiveValue::set((now + Duration::days(ttl_days)).into());
        let session = self.update(db).await?;
        let token = format!("{}.{secret}", session.pid);
        Ok((session, token))
    }

    /// # Errors
    /// DB error.
    pub async fn revoke(mut self, db: &DatabaseConnection) -> ModelResult<Model> {
        self.revoked_at = ActiveValue::set(Some(Utc::now().into()));
        Ok(self.update(db).await?)
    }
}
