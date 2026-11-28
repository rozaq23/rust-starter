//! Audit log (`/api/internal/audit-logs`): read-only.

use loco_rs::prelude::*;

use crate::{
    controllers::access,
    dtos::common::Page,
    models::audit_logs::{self, ListParams},
    views::audit_logs::{AuditAction, AuditLogResponse},
};

#[debug_handler]
async fn list(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    Query(params): Query<ListParams>,
) -> Result<Response> {
    access::authorize(&ctx, &auth, "core.settings.audit_log.read").await?;
    let page = audit_logs::Model::list(&ctx.db, &params).await?;
    format::json(Page::<AuditLogResponse>::from_query(page))
}

#[debug_handler]
async fn actions(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    access::authorize(&ctx, &auth, "core.settings.audit_log.read").await?;
    format::json(AuditAction::all())
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("api/internal/audit-logs/")
        .add("/", get(list))
        .add("/actions", get(actions))
}
