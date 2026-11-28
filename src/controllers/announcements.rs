//! Announcements (`/api/internal/announcements`): managed by admins; users see the live ones and mark
//! them read.

use loco_rs::prelude::*;
use serde_json::json;

use serde::Deserialize;

use crate::{
    controllers::access,
    models::{
        announcement_reads,
        announcements::{self, Params},
    },
    views::announcements::{ActiveAnnouncement, AnnouncementResponse},
};

fn render(list: &[announcements::Model]) -> Result<Response> {
    format::json(
        list.iter()
            .map(AnnouncementResponse::from)
            .collect::<Vec<_>>(),
    )
}

/// What the signed-in user should see right now, and which of it they have read.
#[debug_handler]
async fn active(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    let user = access::current_user(&ctx, &auth).await?;
    let live = announcements::Model::active_for_user(&ctx.db, &user).await?;
    format::json(
        live.iter()
            .map(|(a, is_read)| ActiveAnnouncement {
                announcement: AnnouncementResponse::from(a),
                is_read: *is_read,
            })
            .collect::<Vec<_>>(),
    )
}

#[derive(Debug, Deserialize)]
pub struct ReadParams {
    /// Announcement public ids.
    pub ids: Vec<Uuid>,
}

/// Mark announcements read for the signed-in user. Only ones they can see now count.
#[debug_handler]
async fn read(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    Json(params): Json<ReadParams>,
) -> Result<Response> {
    let user = access::current_user(&ctx, &auth).await?;
    let ids: Vec<i64> = announcements::Model::active_for_user(&ctx.db, &user)
        .await?
        .iter()
        .filter(|(a, _)| params.ids.contains(&a.pid))
        .map(|(a, _)| a.id)
        .collect();
    announcement_reads::Model::mark(&ctx.db, user.id, &ids).await?;
    format::json(json!({}))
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
        .prefix("api/internal/announcements/")
        .add("/", get(list))
        .add("/", post(create))
        .add("/active", get(active))
        .add("/read", post(read))
        .add("/{id}", put(update))
        .add("/{id}", delete(remove))
}
