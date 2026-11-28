//! Development-only shortcuts (`/api/internal/dev`): one-click sign-in from the login page.
//!
//! Registered in `App::routes` only for the development and test environments, and every
//! handler checks again, so production has no way in. Signing in here skips the password
//! and 2FA on purpose — never enable it anywhere reachable by others.

use axum::http::HeaderMap;
use loco_rs::{environment::Environment, prelude::*};
use serde::Deserialize;

use crate::{controllers::auth::start_session, models::users, views::auth::UserInfo};

/// How many accounts the login page lists.
const LISTED_USERS: u64 = 20;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DevLoginParams {
    pub user_id: String,
}

/// Whether the dev shortcuts may exist in this environment.
#[must_use]
pub fn enabled(environment: &Environment) -> bool {
    matches!(environment, Environment::Development | Environment::Test)
}

fn guard(ctx: &AppContext) -> Result<()> {
    if enabled(&ctx.environment) {
        Ok(())
    } else {
        Err(Error::NotFound)
    }
}

/// Active accounts to pick from.
#[debug_handler]
async fn list_users(State(ctx): State<AppContext>) -> Result<Response> {
    guard(&ctx)?;
    let params = users::ListParams {
        page_size: Some(LISTED_USERS),
        banned: Some(false),
        ..Default::default()
    };
    let (rows, _) = users::Model::list(&ctx.db, &params).await?;
    format::json(
        rows.iter()
            .map(|(user, roles)| UserInfo::new(user, roles))
            .collect::<Vec<_>>(),
    )
}

/// Open a session as any active user, without password or 2FA.
#[debug_handler]
async fn login_as(
    State(ctx): State<AppContext>,
    headers: HeaderMap,
    Json(params): Json<DevLoginParams>,
) -> Result<Response> {
    guard(&ctx)?;
    let user = users::Model::find_by_pid(&ctx.db, &params.user_id).await?;
    if !user.can_sign_in() {
        return bad_request("This account is disabled.");
    }
    tracing::warn!(user = %user.pid, "dev login used");
    start_session(&ctx, &user, &headers).await
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("api/internal/dev/")
        .add("/users", get(list_users))
        .add("/login", post(login_as))
}
