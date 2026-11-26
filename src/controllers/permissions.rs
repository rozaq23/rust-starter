//! Read-only catalogs used by the role editor: permissions, features, menu.

use loco_rs::prelude::*;

use crate::{
    controllers::access,
    views::me::{Feature, Menu, PermissionItem},
};

/// The catalogs are needed both to browse permissions and to edit roles.
async fn allow(ctx: &AppContext, auth: &auth::JWT) -> Result<()> {
    let user = access::current_user(ctx, auth).await?;
    let permissions = user.permissions(&ctx.db).await?;
    access::ensure_2fa(ctx, auth, &user, &permissions).await?;
    if permissions.can("iam.permission.read") || permissions.can("iam.role.read") {
        Ok(())
    } else {
        access::forbidden("You do not have permission to do this.")
    }
}

#[debug_handler]
async fn permissions(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    allow(&ctx, &auth).await?;
    format::json(PermissionItem::catalog())
}

#[debug_handler]
async fn features(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    allow(&ctx, &auth).await?;
    format::json(Feature::catalog())
}

#[debug_handler]
async fn menu_catalog(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    allow(&ctx, &auth).await?;
    format::json(Menu::new(None))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("api/")
        .add("/permissions", get(permissions))
        .add("/features", get(features))
        .add("/menu-catalog", get(menu_catalog))
}
