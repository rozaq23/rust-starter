//! Application settings (`/api/settings`): the admin page and the public subset.

use std::collections::BTreeMap;

use loco_rs::prelude::*;
use serde::Deserialize;
use serde_json::{json, Value};

use crate::{
    controllers::access,
    mailers::account::{Account, Template},
    models::{app_settings, medias},
    views::app_settings::{PublicSettings, SettingsPage},
};

#[derive(Debug, Deserialize)]
pub struct UpdateParams {
    /// `group.key` → new value. Only the settings being changed.
    pub values: BTreeMap<String, Value>,
}

#[debug_handler]
async fn show(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    access::authorize(&ctx, &auth, "core.setting.read").await?;
    let values = app_settings::Model::current(&ctx).await?;
    format::json(SettingsPage::new(&values))
}

#[debug_handler]
async fn update(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Json(params): Json<UpdateParams>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.setting.update").await?;
    let changes = app_settings::check_changes(&params.values).map_err(Error::BadRequest)?;
    app_settings::verify_media(&ctx.db, &changes)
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
    format::json(SettingsPage::new(&values))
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
    let actor = access::authorize(&ctx, &auth, "core.setting.update").await?;
    if let Err(err) = Account::send_now(&ctx, Template::Test, &actor.email, json!({})).await {
        tracing::warn!(error = %err, "test email failed");
        return bad_request(format!("Email gagal dikirim: {err}"));
    }
    format::json(json!({ "sentTo": actor.email }))
}

/// Write, read and delete a probe file where new uploads go.
#[debug_handler]
async fn test_storage(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    access::authorize(&ctx, &auth, "core.setting.update").await?;
    let driver = medias::check_storage(&ctx).await?;
    format::json(json!({ "driver": driver }))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("api/settings/")
        .add("/", get(show))
        .add("/", put(update))
        .add("/public", get(public))
        .add("/email/test", post(test_email))
        .add("/storage/test", post(test_storage))
}
