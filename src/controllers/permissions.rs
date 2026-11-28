//! The permission catalog, read by the permission page and the role editor.

use loco_rs::prelude::*;

use crate::{controllers::access, views::me::PermissionModule};

/// The catalog is needed to browse permissions, to edit roles, and to pick an API key's
/// permissions by name. It only lists keys and their descriptions.
async fn allow(ctx: &AppContext, auth: &auth::JWT) -> Result<()> {
    let user = access::current_user(ctx, auth).await?;
    let permissions = user.permissions(&ctx.db).await?;
    access::ensure_2fa(ctx, auth, &user, &permissions).await?;
    if permissions.can("core.iam.permissions.read")
        || permissions.can("core.iam.roles.read")
        || permissions.can("core.settings.api_keys.manage")
    {
        Ok(())
    } else {
        access::forbidden("You do not have permission to do this.")
    }
}

#[debug_handler]
async fn permissions(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    allow(&ctx, &auth).await?;
    format::json(PermissionModule::catalog())
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("api/internal/")
        .add("/permissions", get(permissions))
}
