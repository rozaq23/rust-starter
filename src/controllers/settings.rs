//! Application settings (`/api/internal/settings`): the admin page and the public subset.

use std::collections::BTreeMap;

use loco_rs::prelude::*;
use serde::Deserialize;
use serde_json::{json, Value};

use crate::{
    controllers::access,
    mailers::account::{Account, Template},
    models::{app_settings, medias},
    views::app_settings::{PublicSettings, SettingsPage, StorageUsage},
    workers::media_migrate,
};

/// The permission for one settings page (`GROUPS` key): `core.settings.<group>.<action>`.
fn permission(group: &str, action: &str) -> String {
    format!("core.settings.{group}.{action}")
}

#[derive(Debug, Deserialize)]
pub struct UpdateParams {
    /// `group.key` → new value. Only the settings being changed.
    pub values: BTreeMap<String, Value>,
}

#[debug_handler]
async fn show(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    let (_, grants) = access::grants(&ctx, &auth).await?;
    let readable = |group: &str| grants.can(&permission(group, "read"));
    if !app_settings::GROUPS
        .iter()
        .any(|(group, _)| readable(group))
    {
        return access::forbidden("You do not have permission to do this.");
    }
    let values = app_settings::Model::current(&ctx).await?;
    format::json(SettingsPage::new(&values, readable))
}

#[debug_handler]
async fn update(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Json(params): Json<UpdateParams>,
) -> Result<Response> {
    let (actor, grants) = access::grants(&ctx, &auth).await?;
    let changes = app_settings::check_changes(&params.values).map_err(Error::BadRequest)?;
    for (def, _) in &changes {
        grants.require(&permission(def.group, "update"))?;
    }
    app_settings::verify_media(&ctx.db, &changes)
        .await
        .map_err(Error::BadRequest)?;
    let current = app_settings::Model::current(&ctx).await?;
    app_settings::verify_storage(&ctx.db, &current, &changes)
        .await
        .map_err(Error::BadRequest)?;
    // Which settings changed, never their values (some are secrets).
    let changed: Vec<String> = changes.iter().map(|(def, _)| def.id()).collect();
    let values = app_settings::Model::apply(&ctx, changes).await?;
    if !changed.is_empty() {
        client
            .audit(
                &ctx,
                Some(&actor.email),
                "setting.updated",
                None,
                Some(json!({ "changed": changed })),
            )
            .await?;
    }
    format::json(SettingsPage::new(&values, |group| {
        grants.can(&permission(group, "read"))
    }))
}

/// No login needed: the login page shows the app name.
#[debug_handler]
async fn public(State(ctx): State<AppContext>) -> Result<Response> {
    let values = app_settings::Model::current(&ctx).await?;
    format::json(PublicSettings::from(&values))
}

/// Send a test email to the signed-in admin through the current Email settings.
/// Synchronous on purpose: the admin needs to see the SMTP error, if any.
#[debug_handler]
async fn test_email(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.settings.email.update").await?;
    if let Err(err) = Account::send_now(&ctx, Template::Test, &actor.email, json!({})).await {
        tracing::warn!(error = %err, "test email failed");
        return bad_request(format!("Email gagal dikirim: {err}"));
    }
    format::json(json!({ "sentTo": actor.email }))
}

/// Write, read and delete a probe file where new uploads go.
#[debug_handler]
async fn test_storage(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    access::authorize(&ctx, &auth, "core.settings.storage.update").await?;
    let driver = medias::check_storage(&ctx).await?;
    format::json(json!({ "driver": driver }))
}

/// How many Media files each storage holds.
#[debug_handler]
async fn storage_usage(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    access::authorize(&ctx, &auth, "core.settings.storage.read").await?;
    let values = app_settings::Model::current(&ctx).await?;
    let (local, s3) = medias::Model::count_by_driver(&ctx.db).await?;
    format::json(StorageUsage {
        local,
        s3,
        active: values.storage_driver().to_string(),
    })
}

/// Move every Media file to the active storage, in the background. The active storage
/// is probed first, so a wrong setting is reported here instead of in a worker log.
#[debug_handler]
async fn migrate_storage(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.settings.storage.update").await?;
    let driver = medias::check_storage(&ctx).await?;
    let (local, s3) = medias::Model::count_by_driver(&ctx.db).await?;
    let queued = if driver == "s3" { local } else { s3 };
    if queued > 0 {
        media_migrate::Worker::perform_later(&ctx, media_migrate::WorkerArgs {}).await?;
        client
            .audit(
                &ctx,
                Some(&actor.email),
                "media.storage_moved",
                None,
                Some(json!({ "to": driver, "files": queued })),
            )
            .await?;
    }
    format::json(json!({ "queued": queued }))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("api/internal/settings/")
        .add("/", get(show))
        .add("/", put(update))
        .add("/public", get(public))
        .add("/email/test", post(test_email))
        .add("/storage/test", post(test_storage))
        .add("/storage/usage", get(storage_usage))
        .add("/storage/migrate", post(migrate_storage))
}
