//! User administration (`/api/internal/users`). Every action checks an `iam.user.*` / `iam.role.assign` permission.

use loco_rs::prelude::*;
use serde::Deserialize;
use serde_json::json;

use crate::{
    controllers::{access, auth::MIN_PASSWORD_LENGTH},
    mailers::account::{Account, Template},
    models::{notifications, roles, sessions, users},
    views::users::{Created, PermissionSet, UserList, UserResponse, UserRoleIds, UserSummary},
};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InviteParams {
    pub email: String,
    pub name: String,
    /// Optional roles (needs `iam.role.assign`); the default role otherwise.
    #[serde(default)]
    pub role_ids: Vec<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResetPasswordParams {
    pub new_password: String,
}

async fn load_other(ctx: &AppContext, actor: &users::Model, pid: &str) -> Result<users::Model> {
    let user = users::Model::find_by_pid(&ctx.db, pid).await?;
    if user.id == actor.id {
        return bad_request("Use your own profile page for your own account.");
    }
    Ok(user)
}

#[debug_handler]
async fn list(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    Query(params): Query<users::ListParams>,
) -> Result<Response> {
    access::authorize(&ctx, &auth, "core.iam.users.read").await?;
    let (rows, total) = users::Model::list(&ctx.db, &params).await?;
    format::json(UserList {
        data: rows.iter().map(|(u, r)| UserResponse::new(u, r)).collect(),
        total,
    })
}

#[debug_handler]
async fn summary(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    access::authorize(&ctx, &auth, "core.iam.users.read").await?;
    let (total, active, archived) = users::Model::counts(&ctx.db).await?;
    format::json(UserSummary {
        total,
        active,
        archived,
    })
}

#[debug_handler]
async fn create(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Json(params): Json<users::CreateParams>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.iam.users.create").await?;
    if params.password.chars().count() < MIN_PASSWORD_LENGTH {
        return bad_request("The password must be at least 8 characters.");
    }
    let user = users::Model::create_by_admin(&ctx.db, &params).await?;
    client
        .audit(
            &ctx,
            Some(&actor.email),
            "user.created",
            Some(&user.email),
            None,
        )
        .await?;
    format::json(Created {
        id: user.pid.to_string(),
    })
}

#[debug_handler]
async fn get_roles(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    Path(id): Path<String>,
) -> Result<Response> {
    access::authorize(&ctx, &auth, "core.iam.users.read").await?;
    let user = users::Model::find_by_pid(&ctx.db, &id).await?;
    let roles = user.roles(&ctx.db).await?;
    format::json(UserRoleIds {
        role_ids: roles.iter().map(|r| r.pid.to_string()).collect(),
    })
}

#[debug_handler]
async fn set_roles(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Path(id): Path<String>,
    Json(params): Json<UserRoleIds>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.iam.roles.assign").await?;
    let user = load_other(&ctx, &actor, &id).await?;
    let role_ids = roles::Model::ids_for_pids(&ctx.db, &params.role_ids).await?;
    user.set_roles(&ctx.db, &role_ids).await?;
    let keys: Vec<String> = user
        .roles(&ctx.db)
        .await?
        .into_iter()
        .map(|r| r.key)
        .collect();
    notifications::emit(
        &ctx,
        "core.iam.users.roles_changed",
        &notifications::Message {
            title: "Peran Anda diubah",
            body: Some(&format!(
                "Peran Anda sekarang: {}.",
                if keys.is_empty() {
                    "-".to_string()
                } else {
                    keys.join(", ")
                }
            )),
            url: Some("/dashboard"),
        },
        Some(&user),
    )
    .await?;
    client
        .audit(
            &ctx,
            Some(&actor.email),
            "user.roles_changed",
            Some(&user.email),
            Some(json!({ "roles": keys })),
        )
        .await?;
    format::json(json!({}))
}

#[debug_handler]
async fn permissions(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    Path(id): Path<String>,
) -> Result<Response> {
    access::authorize(&ctx, &auth, "core.iam.users.read").await?;
    let user = users::Model::find_by_pid(&ctx.db, &id).await?;
    let roles = user.roles(&ctx.db).await?;
    let permissions = user.permissions(&ctx.db).await?;
    format::json(PermissionSet::new(&permissions, &roles))
}

#[debug_handler]
async fn activate(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Path(id): Path<String>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.iam.users.update").await?;
    let user = load_other(&ctx, &actor, &id).await?;
    let changed = !user.is_active;
    let user = user.set_status(&ctx.db, true).await?;
    client
        .audit(
            &ctx,
            Some(&actor.email),
            "user.activated",
            Some(&user.email),
            None,
        )
        .await?;
    if changed {
        user.announce_status(&ctx, &actor.name).await?;
    }
    format::json(json!({}))
}

/// Deactivating also ends every session of that user.
#[debug_handler]
async fn deactivate(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Path(id): Path<String>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.iam.users.update").await?;
    let user = load_other(&ctx, &actor, &id).await?;
    let changed = user.is_active;
    let user = user.set_status(&ctx.db, false).await?;
    client
        .audit(
            &ctx,
            Some(&actor.email),
            "user.deactivated",
            Some(&user.email),
            None,
        )
        .await?;
    if changed {
        user.announce_status(&ctx, &actor.name).await?;
    }
    format::json(json!({}))
}

#[debug_handler]
async fn reset_password(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Path(id): Path<String>,
    Json(params): Json<ResetPasswordParams>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.iam.users.update").await?;
    if params.new_password.chars().count() < MIN_PASSWORD_LENGTH {
        return bad_request("The password must be at least 8 characters.");
    }
    let user = load_other(&ctx, &actor, &id).await?;
    let user = user
        .into_active_model()
        .reset_password(&ctx.db, &params.new_password)
        .await?;
    sessions::Model::revoke_all_for_user(&ctx.db, user.id, None).await?;
    notifications::emit(
        &ctx,
        "core.iam.users.password_reset",
        &notifications::Message {
            title: "Kata sandi Anda diatur ulang oleh admin",
            body: Some("Gunakan kata sandi baru dari admin, lalu gantilah di halaman Keamanan."),
            url: Some("/account/security"),
        },
        Some(&user),
    )
    .await?;
    client
        .audit(
            &ctx,
            Some(&actor.email),
            "user.password_reset",
            Some(&user.email),
            None,
        )
        .await?;
    format::json(json!({}))
}

/// "Delete" archives: the user disappears from lists, loses every session and cannot
/// sign in, but can be restored.
#[debug_handler]
async fn remove(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Path(id): Path<String>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.iam.users.delete").await?;
    let user = load_other(&ctx, &actor, &id).await?;
    if user.is_archived() {
        return bad_request("Pengguna ini sudah diarsipkan.");
    }
    let user = user.into_active_model().archive(&ctx.db).await?;
    sessions::Model::revoke_all_for_user(&ctx.db, user.id, None).await?;
    client
        .audit(
            &ctx,
            Some(&actor.email),
            "user.archived",
            Some(&user.email),
            None,
        )
        .await?;
    format::json(json!({}))
}

#[debug_handler]
async fn restore(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Path(id): Path<String>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.iam.users.delete").await?;
    let user = load_other(&ctx, &actor, &id).await?;
    if !user.is_archived() {
        return bad_request("Pengguna ini tidak diarsipkan.");
    }
    let user = user.into_active_model().restore(&ctx.db).await?;
    client
        .audit(
            &ctx,
            Some(&actor.email),
            "user.restored",
            Some(&user.email),
            None,
        )
        .await?;
    format::json(json!({}))
}

/// Permanent deletion, only for an archived user (two deliberate steps).
#[debug_handler]
async fn purge(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Path(id): Path<String>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.iam.users.delete").await?;
    let user = load_other(&ctx, &actor, &id).await?;
    if !user.is_archived() {
        return bad_request("Arsipkan pengguna terlebih dahulu sebelum menghapus permanen.");
    }
    client
        .audit(
            &ctx,
            Some(&actor.email),
            "user.purged",
            Some(&user.email),
            None,
        )
        .await?;
    user.delete(&ctx.db).await?;
    format::json(json!({}))
}

async fn send_invite(ctx: &AppContext, user: &users::Model) -> Result<()> {
    let token = user.email_verification_token.clone().unwrap_or_default();
    Account::deliver_later(
        ctx,
        Template::Invite,
        &user.email,
        json!({
            "name": user.shown_name(),
            "link": format!("{}/accept-invite?token={token}", ctx.config.server.full_url()),
            "valid_days": users::INVITE_VALID_DAYS,
        }),
    )
    .await
}

/// Invite someone by email: they set their own password through the link.
#[debug_handler]
async fn invite(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Json(params): Json<InviteParams>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.iam.users.create").await?;
    let role_ids = if params.role_ids.is_empty() {
        vec![]
    } else {
        if !actor
            .permissions(&ctx.db)
            .await?
            .can("core.iam.roles.assign")
        {
            return access::forbidden("You do not have permission to assign roles.");
        }
        roles::Model::ids_for_pids(&ctx.db, &params.role_ids).await?
    };
    let user =
        users::Model::create_invited(&ctx.db, params.email.trim(), params.name.trim()).await?;
    if !role_ids.is_empty() {
        user.set_roles(&ctx.db, &role_ids).await?;
    }
    send_invite(&ctx, &user).await?;
    client
        .audit(
            &ctx,
            Some(&actor.email),
            "user.invited",
            Some(&user.email),
            None,
        )
        .await?;
    format::json(Created {
        id: user.pid.to_string(),
    })
}

/// Send the invitation again with a fresh link.
#[debug_handler]
async fn resend_invite(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Path(id): Path<String>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.iam.users.create").await?;
    let user = load_other(&ctx, &actor, &id).await?;
    if !user.invite_pending() {
        return bad_request("Pengguna ini sudah menerima undangan.");
    }
    let user = user
        .into_active_model()
        .set_email_verification_sent(&ctx.db)
        .await?;
    send_invite(&ctx, &user).await?;
    client
        .audit(
            &ctx,
            Some(&actor.email),
            "user.invited",
            Some(&user.email),
            Some(json!({ "resend": true })),
        )
        .await?;
    format::json(json!({}))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("api/internal/users/")
        .add("/", get(list))
        .add("/", post(create))
        .add("/summary", get(summary))
        .add("/invite", post(invite))
        .add("/{id}/resend-invite", post(resend_invite))
        .add("/{id}", delete(remove))
        .add("/{id}/restore", post(restore))
        .add("/{id}/purge", post(purge))
        .add("/{id}/roles", get(get_roles))
        .add("/{id}/roles", put(set_roles))
        .add("/{id}/permissions", get(permissions))
        .add("/{id}/activate", post(activate))
        .add("/{id}/deactivate", post(deactivate))
        .add("/{id}/reset-password", post(reset_password))
}
