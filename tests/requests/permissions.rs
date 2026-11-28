use loco_rs::testing::prelude::*;
use sea_orm::{ActiveModelTrait, ActiveValue};
use serde_json::json;
use serial_test::serial;
use starter::{app::App, models::roles, views::me::PermissionModule};

use super::prepare_data::{self, auth_header};

#[tokio::test]
#[serial]
async fn catalog_needs_a_permission() {
    request::<App, _, _>(|request, ctx| async move {
        assert_eq!(
            request.get("/api/internal/permissions").await.status_code(),
            401
        );

        let employee = prepare_data::init_employee(&request, &ctx).await;
        let (k, v) = auth_header(&employee.token);
        assert_eq!(
            request
                .get("/api/internal/permissions")
                .add_header(k, v)
                .await
                .status_code(),
            403
        );

        // Creating an API key picks permissions from the catalog too.
        roles::ActiveModel {
            key: ActiveValue::Set("integrasi".into()),
            name: ActiveValue::Set("Integrasi".into()),
            is_active: ActiveValue::Set(true),
            is_system: ActiveValue::Set(false),
            permission_keys: ActiveValue::Set(json!(["core.settings.api_keys.manage"])),
            ..Default::default()
        }
        .insert(&ctx.db)
        .await
        .unwrap();
        let integrator =
            prepare_data::init_user_login(&request, &ctx, "integrasi@example.com", "integrasi")
                .await;
        let (k, v) = auth_header(&integrator.token);
        assert_eq!(
            request
                .get("/api/internal/permissions")
                .add_header(k, v)
                .await
                .status_code(),
            200
        );

        let admin = prepare_data::init_admin(&request, &ctx).await;
        let (k, v) = auth_header(&admin.token);
        let response = request
            .get("/api/internal/permissions")
            .add_header(k, v)
            .await;
        assert_eq!(response.status_code(), 200);
        let modules: Vec<PermissionModule> = serde_json::from_str(&response.text()).unwrap();

        // module → group → menu → permission, every catalog key exactly once.
        let mut keys: Vec<(&str, &str, &str, &str)> = modules
            .iter()
            .flat_map(|m| {
                m.groups.iter().flat_map(move |g| {
                    g.menus.iter().flat_map(move |menu| {
                        menu.permissions.iter().map(move |p| {
                            (
                                m.label.as_str(),
                                g.label.as_str(),
                                menu.label.as_str(),
                                p.key.as_str(),
                            )
                        })
                    })
                })
            })
            .collect();
        assert_eq!(keys.len(), roles::PERMISSIONS.len());
        keys.sort_unstable_by_key(|k| k.3);
        keys.dedup_by_key(|k| k.3);
        assert_eq!(keys.len(), roles::PERMISSIONS.len());

        let place = |key: &str| keys.iter().find(|k| k.3 == key).map(|k| (k.0, k.1, k.2));
        assert_eq!(
            place("core.iam.users.read"),
            Some(("Core System", "Identity & Access", "Users"))
        );
        assert_eq!(
            place("core.content.media.read"),
            Some(("Core System", "Konten", "Media"))
        );
        assert_eq!(
            place("core.settings.email.update"),
            Some(("Core System", "Pengaturan", "Email"))
        );
        assert_eq!(
            place("core.settings.audit_log.read"),
            Some(("Core System", "Pengaturan", "Audit log"))
        );
    })
    .await;
}
