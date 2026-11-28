//! The signed-in user's API keys (`/api/internal/api-keys`).
//!
//! Managing keys needs a real sign-in: a request made with an API key gets 403 here,
//! so a leaked key cannot mint more keys.

use loco_rs::prelude::*;
use serde_json::json;

use crate::{
    controllers::access,
    models::api_keys::{self, CreateParams},
    views::api_keys::{ApiKeyResponse, CreatedApiKey},
};

async fn manager(ctx: &AppContext, auth: &auth::JWT) -> Result<crate::models::users::Model> {
    if access::api_key_pid(&auth.claims).is_some() {
        return access::forbidden("API keys cannot manage API keys.");
    }
    access::authorize(ctx, auth, "core.settings.api_keys.manage").await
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
            Some(json!({ "permissions": key.permissions() })),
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
        .add("/{id}", delete(remove))
}
