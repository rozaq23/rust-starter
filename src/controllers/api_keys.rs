//! The signed-in user's API keys (`/api/internal/api-keys`).
//!
//! Managing keys needs a real sign-in (keys only work on `/api/v1`), so a leaked key cannot
//! mint more keys.

use loco_rs::prelude::*;
use serde_json::json;

use crate::{
    controllers::access,
    models::api_keys::{self, CreateParams},
    views::api_keys::{ApiKeyResponse, ApiScope, CreatedApiKey},
};

async fn manager(ctx: &AppContext, auth: &auth::JWT) -> Result<crate::models::users::Model> {
    access::authorize(ctx, auth, "core.settings.api_keys.manage").await
}

/// The scopes a key can carry, and which of them this user may put on one.
#[debug_handler]
async fn scopes(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    let user = manager(&ctx, &auth).await?;
    let held = user.permissions(&ctx.db).await?;
    format::json(
        api_keys::SCOPES
            .iter()
            .map(|(scope, description, permission)| ApiScope {
                scope: (*scope).to_string(),
                description: (*description).to_string(),
                allowed: held.can(permission),
            })
            .collect::<Vec<_>>(),
    )
}

#[debug_handler]
async fn list(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    let user = manager(&ctx, &auth).await?;
    let keys = api_keys::Model::list_for(&ctx.db, user.id).await?;
    format::json(keys.iter().map(ApiKeyResponse::from).collect::<Vec<_>>())
}

#[debug_handler]
async fn create(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Json(params): Json<CreateParams>,
) -> Result<Response> {
    let user = manager(&ctx, &auth).await?;
    let (key, secret) = api_keys::Model::create(&ctx.db, &user, &params).await?;
    client
        .audit(
            &ctx,
            Some(&user.email),
            "apikey.created",
            Some(&key.name),
            Some(json!({ "scopes": key.scopes() })),
        )
        .await?;
    format::json(CreatedApiKey {
        api_key: ApiKeyResponse::from(&key),
        secret,
    })
}

#[debug_handler]
async fn remove(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Path(id): Path<Uuid>,
) -> Result<Response> {
    let user = manager(&ctx, &auth).await?;
    let key = api_keys::Model::find_own(&ctx.db, user.id, &id).await?;
    let name = key.name.clone();
    key.delete(&ctx.db).await?;
    client
        .audit(&ctx, Some(&user.email), "apikey.deleted", Some(&name), None)
        .await?;
    format::json(json!({}))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("api/internal/api-keys/")
        .add("/", get(list))
        .add("/", post(create))
        .add("/scopes", get(scopes))
        .add("/{id}", delete(remove))
}
