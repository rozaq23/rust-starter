//! The signed-in user's notifications (`/api/internal/notifications`).

use loco_rs::prelude::*;
use serde_json::json;

use crate::{
    controllers::access,
    models::notifications,
    views::notifications::{NotificationFeed, NotificationItem},
};

#[debug_handler]
async fn list(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    let user = access::current_user(&ctx, &auth).await?;
    let (items, unread) = notifications::Model::recent_for(&ctx.db, user.id).await?;
    format::json(NotificationFeed {
        items: items.iter().map(NotificationItem::from).collect(),
        unread,
    })
}

#[debug_handler]
async fn read(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    Path(id): Path<Uuid>,
) -> Result<Response> {
    let user = access::current_user(&ctx, &auth).await?;
    notifications::Model::mark_read(&ctx.db, user.id, Some(id)).await?;
    format::json(json!({}))
}

#[debug_handler]
async fn read_all(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    let user = access::current_user(&ctx, &auth).await?;
    notifications::Model::mark_read(&ctx.db, user.id, None).await?;
    format::json(json!({}))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("api/internal/notifications/")
        .add("/", get(list))
        .add("/read-all", post(read_all))
        .add("/{id}/read", post(read))
}
