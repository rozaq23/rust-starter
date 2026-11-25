//! User administration (`/api/users`). Every action checks an `iam.user.*` / `iam.role.assign` permission.

use loco_rs::prelude::*;
use serde::Deserialize;
use serde_json::json;

use crate::{
    controllers::{access, auth::MIN_PASSWORD_LENGTH},
    models::{sessions, users},
    views::users::{Created, PermissionSet, UserList, UserResponse, UserRoleIds, UserSummary},
};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResetPasswordParams {
    pub new_password: String,
}

async fn load_other(ctx: &AppContext, actor: &users::Model, pid: &str) -> Result<users::Model> {
    let user = users::Model::find_by_pid(&ctx.db, pid).await?;
    if user.id == actor.id {
        return bad_request("Use your own profile page for your own account.");
    }
    Ok(user)
}

#[debug_handler]
async fn list(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    Query(params): Query<users::ListParams>,
) -> Result<Response> {
    access::authorize(&ctx, &auth, "iam.user.read").await?;
    let (rows, total) = users::Model::list(&ctx.db, &params).await?;
    format::json(UserList {
        data: rows.iter().map(|(u, r)| UserResponse::new(u, r)).collect(),
        total,
    })
}

#[debug_handler]
async fn summary(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    access::authorize(&ctx, &auth, "iam.user.read").await?;
    let (total, active) = users::Model::counts(&ctx.db).await?;
    format::json(UserSummary { total, active })
}

#[debug_handler]
async fn create(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    Json(params): Json<users::CreateParams>,
) -> Result<Response> {
    access::authorize(&ctx, &auth, "iam.user.create").await?;
    if params.password.chars().count() < MIN_PASSWORD_LENGTH {
        return bad_request("The password must be at least 8 characters.");
    }
    let user = users::Model::create_by_admin(&ctx.db, &params).await?;
    format::json(Created {
        id: user.pid.to_string(),
    })
}

#[debug_handler]
async fn get_roles(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    Path(id): Path<String>,
) -> Result<Response> {
    access::authorize(&ctx, &auth, "iam.user.read").await?;
    let user = users::Model::find_by_pid(&ctx.db, &id).await?;
    let roles = user.roles(&ctx.db).await?;
    format::json(UserRoleIds {
        role_ids: roles.iter().map(|r| r.id.to_string()).collect(),
    })
}

#[debug_handler]
async fn set_roles(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    Path(id): Path<String>,
    Json(params): Json<UserRoleIds>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "iam.role.assign").await?;
    let user = load_other(&ctx, &actor, &id).await?;
    let role_ids = params
        .role_ids
        .iter()
        .map(|id| id.parse::<i64>())
        .collect::<std::result::Result<Vec<_>, _>>()
        .map_err(|_| Error::BadRequest("invalid role id".into()))?;
    user.set_roles(&ctx.db, &role_ids).await?;
    format::json(json!({}))
}

#[debug_handler]
async fn permissions(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    Path(id): Path<String>,
) -> Result<Response> {
    access::authorize(&ctx, &auth, "iam.user.read").await?;
    let user = users::Model::find_by_pid(&ctx.db, &id).await?;
    let roles = user.roles(&ctx.db).await?;
    let permissions = user.permissions(&ctx.db).await?;
    format::json(PermissionSet::new(&permissions, &roles))
}

#[debug_handler]
async fn activate(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    Path(id): Path<String>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "iam.user.update").await?;
    let user = load_other(&ctx, &actor, &id).await?;
    user.into_active_model().set_active(&ctx.db, true).await?;
    format::json(json!({}))
}

/// Deactivating also ends every session of that user.
#[debug_handler]
async fn deactivate(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    Path(id): Path<String>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "iam.user.update").await?;
    let user = load_other(&ctx, &actor, &id).await?;
    let user = user.into_active_model().set_active(&ctx.db, false).await?;
    sessions::Model::revoke_all_for_user(&ctx.db, user.id, None).await?;
    format::json(json!({}))
}

#[debug_handler]
async fn reset_password(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    Path(id): Path<String>,
    Json(params): Json<ResetPasswordParams>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "iam.user.update").await?;
    if params.new_password.chars().count() < MIN_PASSWORD_LENGTH {
        return bad_request("The password must be at least 8 characters.");
    }
    let user = load_other(&ctx, &actor, &id).await?;
    let user = user
        .into_active_model()
        .reset_password(&ctx.db, &params.new_password)
        .await?;
    sessions::Model::revoke_all_for_user(&ctx.db, user.id, None).await?;
    format::json(json!({}))
}

#[debug_handler]
async fn remove(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    Path(id): Path<String>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "iam.user.delete").await?;
    let user = load_other(&ctx, &actor, &id).await?;
    user.delete(&ctx.db).await?;
    format::json(json!({}))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("api/users/")
        .add("/", get(list))
        .add("/", post(create))
        .add("/summary", get(summary))
        .add("/{id}", delete(remove))
        .add("/{id}/roles", get(get_roles))
        .add("/{id}/roles", put(set_roles))
        .add("/{id}/permissions", get(permissions))
        .add("/{id}/activate", post(activate))
        .add("/{id}/deactivate", post(deactivate))
        .add("/{id}/reset-password", post(reset_password))
}
