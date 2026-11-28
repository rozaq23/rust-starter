//! The signed-in user's own data (`/api/internal/me`).

use std::path::PathBuf;

use axum::http::header;
use base64::Engine;
use loco_rs::prelude::*;
use serde::Deserialize;
use serde_json::json;

use crate::{
    controllers::access,
    models::{app_settings, users},
    views::{
        me::{Menu, Profile},
        users::PermissionSet,
    },
};

/// Largest accepted avatar (decoded).
const MAX_AVATAR_BYTES: usize = 2 * 1024 * 1024;
const AVATAR_TYPES: &[(&str, &str)] = &[
    ("image/jpeg", "jpg"),
    ("image/png", "png"),
    ("image/webp", "webp"),
];

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProfileParams {
    pub name: String,
    pub display_name: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContactParams {
    pub whatsapp_number: String,
    pub telegram_chat_id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AvatarParams {
    pub image_base64: String,
    pub content_type: String,
}

fn avatar_path(key: &str) -> PathBuf {
    PathBuf::from("avatars").join(key)
}

/// Avatar keys are `<random>.<ext>`; anything else never reaches the storage.
fn is_avatar_key(key: &str) -> bool {
    key.split_once('.').is_some_and(|(name, ext)| {
        !name.is_empty()
            && name.chars().all(|c| c.is_ascii_alphanumeric())
            && AVATAR_TYPES.iter().any(|(_, e)| *e == ext)
    })
}

async fn profile_of(ctx: &AppContext, user: &users::Model) -> Result<Response> {
    let roles = user.roles(&ctx.db).await?;
    let super_admin = user.permissions(&ctx.db).await?.super_admin;
    let setup_required = !user.mfa_enabled()
        && app_settings::Model::current(ctx)
            .await?
            .requires_2fa(super_admin);
    format::json(Profile::new(user, &roles, setup_required))
}

#[debug_handler]
async fn permissions(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    let user = access::current_user(&ctx, &auth).await?;
    let roles = user.roles(&ctx.db).await?;
    let permissions = user.permissions(&ctx.db).await?;
    format::json(PermissionSet::new(&permissions, &roles))
}

#[debug_handler]
async fn menu(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    let user = access::current_user(&ctx, &auth).await?;
    let permissions = user.permissions(&ctx.db).await?;
    format::json(Menu::new(&permissions))
}

#[debug_handler]
async fn profile(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    let user = access::current_user(&ctx, &auth).await?;
    profile_of(&ctx, &user).await
}

#[debug_handler]
async fn update_profile(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    Json(params): Json<ProfileParams>,
) -> Result<Response> {
    let user = access::current_user(&ctx, &auth).await?;
    let user = user
        .into_active_model()
        .update_profile(&ctx.db, params.name.trim().to_string(), params.display_name)
        .await?;
    profile_of(&ctx, &user).await
}

/// Where chat notifications reach me (empty strings clear them).
#[debug_handler]
async fn update_contacts(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    Json(params): Json<ContactParams>,
) -> Result<Response> {
    let user = access::current_user(&ctx, &auth).await?;
    let whatsapp = users::normalize_whatsapp(&params.whatsapp_number)
        .map_err(|e| Error::BadRequest(e.into()))?;
    let telegram = users::normalize_telegram_chat_id(&params.telegram_chat_id)
        .map_err(|e| Error::BadRequest(e.into()))?;
    let user = user
        .into_active_model()
        .set_contacts(&ctx.db, whatsapp, telegram)
        .await?;
    profile_of(&ctx, &user).await
}

#[debug_handler]
async fn upload_avatar(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    Json(params): Json<AvatarParams>,
) -> Result<Response> {
    let user = access::current_user(&ctx, &auth).await?;
    let Some((_, ext)) = AVATAR_TYPES.iter().find(|(t, _)| *t == params.content_type) else {
        return bad_request("The photo must be a JPEG, PNG or WebP image.");
    };
    let Ok(bytes) =
        base64::engine::general_purpose::STANDARD.decode(params.image_base64.as_bytes())
    else {
        return bad_request("The photo could not be read.");
    };
    if bytes.len() > MAX_AVATAR_BYTES {
        return bad_request("The photo must be at most 2 MB.");
    }
    let key = format!("{}.{ext}", loco_rs::hash::random_string(24));
    ctx.storage
        .upload(&avatar_path(&key), &bytes.into())
        .await
        .map_err(|e| Error::Any(e.into()))?;
    let old = user.avatar_key.clone();
    let user = user
        .into_active_model()
        .set_avatar_key(&ctx.db, Some(key))
        .await?;
    if let Some(old) = old {
        // A leftover file is harmless, so a failed delete does not fail the request.
        let _ = ctx.storage.delete(&avatar_path(&old)).await;
    }
    profile_of(&ctx, &user).await
}

#[debug_handler]
async fn delete_avatar(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    let user = access::current_user(&ctx, &auth).await?;
    if let Some(old) = user.avatar_key.clone() {
        let _ = ctx.storage.delete(&avatar_path(&old)).await;
    }
    let user = user
        .into_active_model()
        .set_avatar_key(&ctx.db, None)
        .await?;
    profile_of(&ctx, &user).await
}

/// Public on purpose (`<img>` sends no bearer token); keys are random and unguessable.
#[debug_handler]
async fn show_avatar(State(ctx): State<AppContext>, Path(key): Path<String>) -> Result<Response> {
    if !is_avatar_key(&key) {
        return Err(Error::NotFound);
    }
    let bytes: Vec<u8> = ctx
        .storage
        .download(&avatar_path(&key))
        .await
        .map_err(|_| Error::NotFound)?;
    let ext = key.rsplit('.').next().unwrap_or_default();
    let content_type = AVATAR_TYPES
        .iter()
        .find(|(_, e)| *e == ext)
        .map_or("application/octet-stream", |(t, _)| t);
    format::render()
        .header(header::CONTENT_TYPE, content_type)
        .header(header::CACHE_CONTROL, "public, max-age=31536000, immutable")
        .response()
        .body(axum::body::Body::from(bytes))
        .map_err(|e| Error::Any(e.into()))
}

#[debug_handler]
async fn sidebar_badges(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    access::current_user(&ctx, &auth).await?;
    format::json(json!({ "badges": [] }))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("api/internal/me/")
        .add("/permissions", get(permissions))
        .add("/menu", get(menu))
        .add("/sidebar-badges", get(sidebar_badges))
        .add("/profile", get(profile))
        .add("/profile", patch(update_profile))
        .add("/contacts", put(update_contacts))
        .add("/profile/avatar", put(upload_avatar))
        .add("/profile/avatar", delete(delete_avatar))
        .add("/avatar/{key}", get(show_avatar))
}
