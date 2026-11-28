//! Role administration (`/api/internal/roles`).

use loco_rs::prelude::*;
use serde_json::json;

use crate::{controllers::access, models::roles, views::roles::RoleResponse};

#[debug_handler]
async fn list(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    access::authorize(&ctx, &auth, "core.iam.roles.read").await?;
    let roles = roles::Model::list_all(&ctx.db).await?;
    format::json(roles.iter().map(RoleResponse::from).collect::<Vec<_>>())
}

#[debug_handler]
async fn show(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    Path(id): Path<String>,
) -> Result<Response> {
    access::authorize(&ctx, &auth, "core.iam.roles.read").await?;
    let role = roles::Model::find_by_pid(&ctx.db, &id).await?;
    format::json(RoleResponse::from(&role))
}

#[debug_handler]
async fn create(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Json(params): Json<roles::CreateParams>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.iam.roles.create").await?;
    if params.permission_keys.iter().any(|k| k == roles::WILDCARD) {
        return bad_request("Only the super admin role holds every permission.");
    }
    let role = roles::Model::create(&ctx.db, &params).await?;
    client
        .audit(
            &ctx,
            Some(&actor.email),
            "role.created",
            Some(&role.key),
            None,
        )
        .await?;
    format::json(RoleResponse::from(&role))
}

#[debug_handler]
async fn update(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Path(id): Path<String>,
    Json(params): Json<roles::UpdateParams>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.iam.roles.update").await?;
    let role = roles::Model::find_by_pid(&ctx.db, &id).await?;
    if role.is_locked() {
        return bad_request("The super admin role cannot be changed.");
    }
    if params
        .permission_keys
        .as_ref()
        .is_some_and(|keys| keys.iter().any(|k| k == roles::WILDCARD))
    {
        return bad_request("Only the super admin role holds every permission.");
    }
    let role = role.into_active_model().apply(&ctx.db, params).await?;
    client
        .audit(
            &ctx,
            Some(&actor.email),
            "role.updated",
            Some(&role.key),
            None,
        )
        .await?;
    format::json(RoleResponse::from(&role))
}

#[debug_handler]
async fn remove(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Path(id): Path<String>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.iam.roles.delete").await?;
    let role = roles::Model::find_by_pid(&ctx.db, &id).await?;
    if role.is_system {
        return bad_request("System roles cannot be deleted.");
    }
    client
        .audit(
            &ctx,
            Some(&actor.email),
            "role.deleted",
            Some(&role.key),
            None,
        )
        .await?;
    role.delete(&ctx.db).await?;
    format::json(json!({}))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("api/internal/roles/")
        .add("/", get(list))
        .add("/", post(create))
        .add("/{id}", get(show))
        .add("/{id}", patch(update))
        .add("/{id}", delete(remove))
}
