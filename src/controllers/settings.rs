//! Application settings (`/api/settings`): the admin page and the public subset.

use std::collections::BTreeMap;

use loco_rs::prelude::*;
use serde::Deserialize;
use serde_json::Value;

use crate::{
    controllers::access,
    models::app_settings,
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
    Json(params): Json<UpdateParams>,
) -> Result<Response> {
    access::authorize(&ctx, &auth, "core.setting.update").await?;
    let changes = app_settings::check_changes(&params.values).map_err(Error::BadRequest)?;
    let values = app_settings::Model::apply(&ctx, changes).await?;
    format::json(SettingsPage::new(&values))
}

/// No login needed: the login page shows the app name.
#[debug_handler]
async fn public(State(ctx): State<AppContext>) -> Result<Response> {
    let values = app_settings::Model::current(&ctx).await?;
    format::json(PublicSettings::from(&values))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("api/settings/")
        .add("/", get(show))
        .add("/", put(update))
        .add("/public", get(public))
}
