//! Notifikasi pages (`/api/internal/notify`): senders, addresses, routes and the delivery log.
//! Each page has its own permission (`core.notifications.<page>.read`/`.update`).

use loco_rs::prelude::*;
use serde::Deserialize;
use serde_json::json;

use crate::{
    controllers::access,
    dtos::common::Page,
    models::{
        app_settings,
        notification_addresses::{self, AddressParams},
        notification_deliveries::{self, ListParams, NewDelivery},
        notification_routes,
        notification_senders::{self, SenderParams},
    },
    views::{
        notifications::ChannelResult,
        notify::{AddressResponse, DeliveryResponse, EventRoutes, SenderResponse},
    },
    workers::outbound_message,
};

/// The key a test send is logged under (not an event: nothing routes it).
const TEST_EVENT: &str = "core.notifications.test";

/// 403 unless the user holds one of `permissions`: a list another page picks from is readable
/// with that page's permission too.
async fn read_any(ctx: &AppContext, auth: &auth::JWT, permissions: &[&str]) -> Result<()> {
    let (_, grants) = access::grants(ctx, auth).await?;
    match permissions.iter().find(|p| grants.can(p)) {
        Some(_) => Ok(()),
        None => access::forbidden("You do not have permission to do this."),
    }
}

#[debug_handler]
async fn senders(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    // The address form picks a sender from this list.
    read_any(
        &ctx,
        &auth,
        &[
            "core.notifications.senders.read",
            "core.notifications.addresses.update",
        ],
    )
    .await?;
    let mut out = Vec::new();
    for sender in notification_senders::Model::all(&ctx.db).await? {
        let count = sender.address_count(&ctx.db).await?;
        out.push(SenderResponse::new(&sender, count));
    }
    format::json(out)
}

async fn save_sender(
    ctx: &AppContext,
    auth: &auth::JWT,
    client: &access::Client,
    id: Option<Uuid>,
    params: &SenderParams,
) -> Result<Response> {
    let actor = access::authorize(ctx, auth, "core.notifications.senders.update").await?;
    let existing = match id {
        Some(id) => Some(notification_senders::Model::find_by_pid(&ctx.db, &id).await?),
        None => None,
    };
    let action = if existing.is_some() {
        "notify.sender.updated"
    } else {
        "notify.sender.created"
    };
    let sender = notification_senders::Model::save(&ctx.db, existing, params).await?;
    client
        .audit(
            ctx,
            Some(&actor.email),
            action,
            Some(&sender.name),
            Some(json!({ "provider": sender.provider, "personal": sender.personal, "active": sender.active })),
        )
        .await?;
    let count = sender.address_count(&ctx.db).await?;
    format::json(SenderResponse::new(&sender, count))
}

#[debug_handler]
async fn create_sender(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Json(params): Json<SenderParams>,
) -> Result<Response> {
    save_sender(&ctx, &auth, &client, None, &params).await
}

#[debug_handler]
async fn update_sender(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Path(id): Path<Uuid>,
    Json(params): Json<SenderParams>,
) -> Result<Response> {
    save_sender(&ctx, &auth, &client, Some(id), &params).await
}

#[debug_handler]
async fn delete_sender(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Path(id): Path<Uuid>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.notifications.senders.update").await?;
    let sender = notification_senders::Model::find_by_pid(&ctx.db, &id).await?;
    let name = sender.name.clone();
    sender.remove(&ctx.db).await?;
    client
        .audit(
            &ctx,
            Some(&actor.email),
            "notify.sender.deleted",
            Some(&name),
            None,
        )
        .await?;
    format::json(json!({}))
}

#[debug_handler]
async fn addresses(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    // Aturan picks addresses from this list.
    read_any(
        &ctx,
        &auth,
        &[
            "core.notifications.addresses.read",
            "core.notifications.routes.read",
        ],
    )
    .await?;
    let rows = notification_addresses::Model::all_with_routes(&ctx.db).await?;
    format::json(
        rows.into_iter()
            .map(|(address, sender, events)| AddressResponse::new(&address, &sender, events))
            .collect::<Vec<_>>(),
    )
}

async fn save_address(
    ctx: &AppContext,
    auth: &auth::JWT,
    client: &access::Client,
    id: Option<Uuid>,
    params: &AddressParams,
) -> Result<Response> {
    let actor = access::authorize(ctx, auth, "core.notifications.addresses.update").await?;
    let existing = match id {
        Some(id) => Some(notification_addresses::Model::find_by_pid(&ctx.db, &id).await?),
        None => None,
    };
    let action = if existing.is_some() {
        "notify.address.updated"
    } else {
        "notify.address.created"
    };
    let (address, sender) = notification_addresses::Model::save(&ctx.db, existing, params).await?;
    client
        .audit(
            ctx,
            Some(&actor.email),
            action,
            Some(&address.name),
            Some(json!({ "sender": sender.name, "target": address.target })),
        )
        .await?;
    let events = notification_routes::all(&ctx.db)
        .await?
        .into_iter()
        .filter(|(_, pid)| *pid == address.pid)
        .map(|(key, _)| key)
        .collect();
    format::json(AddressResponse::new(&address, &sender, events))
}

#[debug_handler]
async fn create_address(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Json(params): Json<AddressParams>,
) -> Result<Response> {
    save_address(&ctx, &auth, &client, None, &params).await
}

#[debug_handler]
async fn update_address(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Path(id): Path<Uuid>,
    Json(params): Json<AddressParams>,
) -> Result<Response> {
    save_address(&ctx, &auth, &client, Some(id), &params).await
}

#[debug_handler]
async fn delete_address(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Path(id): Path<Uuid>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.notifications.addresses.update").await?;
    let address = notification_addresses::Model::find_by_pid(&ctx.db, &id).await?;
    let name = address.name.clone();
    address.remove(&ctx.db).await?;
    client
        .audit(
            &ctx,
            Some(&actor.email),
            "notify.address.deleted",
            Some(&name),
            None,
        )
        .await?;
    format::json(json!({}))
}

/// Send a test message to an address right now and report the gateway's answer, so a wrong
/// token or chat id shows up here instead of in Riwayat later.
#[debug_handler]
async fn test_address(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    Path(id): Path<Uuid>,
) -> Result<Response> {
    access::authorize(&ctx, &auth, "core.notifications.addresses.update").await?;
    let address = notification_addresses::Model::find_by_pid(&ctx.db, &id).await?;
    let sender = notification_senders::Entity::find_by_id(address.notification_sender_id)
        .one(&ctx.db)
        .await?
        .ok_or_else(|| Error::NotFound)?;
    let app = app_settings::Model::current(&ctx).await?.app_name();
    let delivery = notification_deliveries::ActiveModel::queue(
        &ctx.db,
        NewDelivery {
            event_key: TEST_EVENT.into(),
            channel: sender.channel.clone(),
            recipient: address.name.clone(),
            target: address.target.clone(),
            thread_id: address.thread_id.clone(),
            title: "Notifikasi uji".into(),
            body: Some(format!(
                "Alamat \"{}\" menerima notifikasi dari {app}.",
                address.name
            )),
            link: None,
            sender_id: sender.id,
            address_id: Some(address.id),
            user_id: None,
        },
    )
    .await?;
    let delivery = outbound_message::deliver(&ctx, delivery).await?;
    let ok = delivery.status == notification_deliveries::SENT;
    format::json(ChannelResult {
        channel: sender.name,
        ok,
        message: if ok {
            format!("Terkirim ke {}.", address.target)
        } else {
            delivery.error.unwrap_or_default()
        },
    })
}

#[debug_handler]
async fn events(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    access::authorize(&ctx, &auth, "core.notifications.routes.read").await?;
    let routes = notification_routes::all(&ctx.db).await?;
    format::json(EventRoutes::all(&routes))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RouteParams {
    address_ids: Vec<Uuid>,
}

#[debug_handler]
async fn set_routes(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Path(key): Path<String>,
    Json(params): Json<RouteParams>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.notifications.routes.update").await?;
    notification_routes::set_for(&ctx.db, &key, &params.address_ids).await?;
    client
        .audit(
            &ctx,
            Some(&actor.email),
            "notify.routes.updated",
            Some(&key),
            Some(json!({ "addresses": params.address_ids.len() })),
        )
        .await?;
    format::json(json!({}))
}

#[debug_handler]
async fn deliveries(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    Query(params): Query<ListParams>,
) -> Result<Response> {
    access::authorize(&ctx, &auth, "core.notifications.deliveries.read").await?;
    let page = notification_deliveries::Model::list(&ctx.db, &params).await?;
    format::json(Page::<DeliveryResponse>::from_query(page))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("api/internal/notify/")
        .add("/senders", get(senders))
        .add("/senders", post(create_sender))
        .add("/senders/{id}", put(update_sender))
        .add("/senders/{id}", delete(delete_sender))
        .add("/addresses", get(addresses))
        .add("/addresses", post(create_address))
        .add("/addresses/{id}", put(update_address))
        .add("/addresses/{id}", delete(delete_address))
        .add("/addresses/{id}/test", post(test_address))
        .add("/events", get(events))
        .add("/events/{key}", put(set_routes))
        .add("/deliveries", get(deliveries))
}
