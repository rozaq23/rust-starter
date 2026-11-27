//! Announcements (`/api/announcements`): managed by admins, shown as a banner.

use loco_rs::prelude::*;
use serde_json::json;

use crate::{
    controllers::access,
    models::announcements::{self, Params},
    views::announcements::AnnouncementResponse,
};

fn render(list: &[announcements::Model]) -> Result<Response> {
    format::json(
        list.iter()
            .map(AnnouncementResponse::from)
            .collect::<Vec<_>>(),
    )
}

/// What the signed-in user should see right now.
#[debug_handler]
async fn active(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    let user = access::current_user(&ctx, &auth).await?;
    let role_pids: Vec<String> = user
        .roles(&ctx.db)
        .await?
        .iter()
        .map(|r| r.pid.to_string())
        .collect();
    render(&announcements::Model::active_for(&ctx.db, &role_pids).await?)
}

#[debug_handler]
async fn list(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    access::authorize(&ctx, &auth, "core.content.announcements.read").await?;
    render(&announcements::Model::list_all(&ctx.db).await?)
}

#[debug_handler]
async fn create(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Json(params): Json<Params>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.content.announcements.manage").await?;
    let item = announcements::Model::create(&ctx.db, &params, &actor.email).await?;
    client
        .audit(
            &ctx,
            Some(&actor.email),
            "announcement.created",
            Some(&item.title),
            None,
        )
        .await?;
    format::json(AnnouncementResponse::from(&item))
}

#[debug_handler]
async fn update(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Path(id): Path<Uuid>,
    Json(params): Json<Params>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.content.announcements.manage").await?;
    let item = announcements::Model::find_by_pid(&ctx.db, &id).await?;
    let item = item.update_with(&ctx.db, &params).await?;
    client
        .audit(
            &ctx,
            Some(&actor.email),
            "announcement.updated",
            Some(&item.title),
            None,
        )
        .await?;
    format::json(AnnouncementResponse::from(&item))
}

#[debug_handler]
async fn remove(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Path(id): Path<Uuid>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.content.announcements.manage").await?;
    let item = announcements::Model::find_by_pid(&ctx.db, &id).await?;
    let title = item.title.clone();
    item.delete(&ctx.db).await?;
    client
        .audit(
            &ctx,
            Some(&actor.email),
            "announcement.deleted",
            Some(&title),
            None,
        )
        .await?;
    format::json(json!({}))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("api/announcements/")
        .add("/", get(list))
        .add("/", post(create))
        .add("/active", get(active))
        .add("/{id}", put(update))
        .add("/{id}", delete(remove))
}
