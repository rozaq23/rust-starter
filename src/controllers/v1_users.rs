//! `/api/v1/users`: the public user API for other systems (first: an HRIS). API keys only
//! (`access::api_key_auth`). Responses are `views::v1_users`, never the SPA's views, so the
//! SPA can change freely; a breaking change here means `/api/v2`.

use axum::http::StatusCode;
use loco_rs::{controller::ErrorDetail, prelude::*};
use serde_json::json;

use crate::{
    controllers::access,
    models::users,
    views::v1_users::{User, UserList},
};

const READ: &str = "users.read";
const STATUS: &str = "users.status";

#[debug_handler]
async fn list(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    Query(params): Query<users::PublicListParams>,
) -> Result<Response> {
    access::api_client(&ctx, &auth, READ).await?;
    let (rows, total) = users::Model::public_list(&ctx.db, &params).await?;
    format::json(UserList {
        data: rows.iter().map(|(u, r)| User::new(u, r)).collect(),
        page: params.page(),
        per_page: params.per_page(),
        total,
    })
}

#[debug_handler]
async fn show(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    Path(id): Path<Uuid>,
) -> Result<Response> {
    access::api_client(&ctx, &auth, READ).await?;
    let user = users::Model::find_by_pid(&ctx.db, &id.to_string()).await?;
    let roles = user.roles(&ctx.db).await?;
    format::json(User::new(&user, &roles))
}

/// Activate or deactivate. Idempotent: no change, no audit entry. A key cannot change its own
/// owner or a super admin, and archived users must be restored in the app first.
async fn set_active(
    ctx: AppContext,
    auth: auth::JWT,
    client: access::Client,
    id: Uuid,
    active: bool,
) -> Result<Response> {
    let (owner, key) = access::api_client(&ctx, &auth, STATUS).await?;
    let user = users::Model::find_by_pid(&ctx.db, &id.to_string()).await?;
    if user.id == owner.id {
        return access::forbidden("An API key cannot change the user who owns it.");
    }
    if user.permissions(&ctx.db).await?.super_admin {
        return access::forbidden("Super admins cannot be changed through the API.");
    }
    if user.is_archived() {
        return Err(Error::CustomError(
            StatusCode::CONFLICT,
            ErrorDetail::new(
                "conflict",
                "The user is archived; restore them in the app first.",
            ),
        ));
    }
    let user = if user.is_active == active {
        user
    } else {
        let user = user.set_status(&ctx.db, active).await?;
        let action = if active {
            "user.activated"
        } else {
            "user.deactivated"
        };
        client
            .audit(
                &ctx,
                Some(&owner.email),
                action,
                Some(&user.email),
                Some(json!({ "apiKey": key.name })),
            )
            .await?;
        user.announce_status(&ctx, &format!("{} (API key {})", owner.name, key.name))
            .await?;
        user
    };
    let roles = user.roles(&ctx.db).await?;
    format::json(User::new(&user, &roles))
}

#[debug_handler]
async fn activate(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Path(id): Path<Uuid>,
) -> Result<Response> {
    set_active(ctx, auth, client, id, true).await
}

/// Also ends every session of that user.
#[debug_handler]
async fn deactivate(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Path(id): Path<Uuid>,
) -> Result<Response> {
    set_active(ctx, auth, client, id, false).await
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("api/v1/users/")
        .add("/", get(list))
        .add("/{id}", get(show))
        .add("/{id}/activate", post(activate))
        .add("/{id}/deactivate", post(deactivate))
}
