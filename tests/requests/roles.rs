use loco_rs::testing::prelude::*;
use serial_test::serial;
use starter::{app::App, models::roles, views::roles::RoleResponse};

use super::prepare_data::{self, auth_header};

#[tokio::test]
#[serial]
async fn builtin_roles_are_listed_and_locked() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let (k, v) = auth_header(&admin.token);
        let res = request.get("/api/internal/roles").add_header(k, v).await;
        let list: Vec<RoleResponse> = serde_json::from_str(&res.text()).unwrap();
        let keys: Vec<_> = list.iter().map(|r| r.key.as_str()).collect();
        assert_eq!(keys, [roles::SUPER_ADMIN, roles::DEFAULT_ROLE]);
        assert!(list[0].is_locked);
        // Only public UUIDs leave the API, never the integer primary key.
        assert!(list.iter().all(|r| uuid::Uuid::parse_str(&r.id).is_ok()));

        let (k, v) = auth_header(&admin.token);
        let res = request
            .patch(&format!("/api/internal/roles/{}", list[0].id))
            .add_header(k, v)
            .json(&serde_json::json!({ "isActive": false }))
            .await;
        assert_eq!(res.status_code(), 400, "super_admin cannot be changed");

        let (k, v) = auth_header(&admin.token);
        let res = request
            .delete(&format!("/api/internal/roles/{}", list[1].id))
            .add_header(k, v)
            .await;
        assert_eq!(res.status_code(), 400, "system roles cannot be deleted");
    })
    .await;
}

#[tokio::test]
#[serial]
async fn a_custom_role_grants_its_permissions() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;

        let (k, v) = auth_header(&admin.token);
        let res = request
            .post("/api/internal/roles")
            .add_header(k, v)
            .json(&serde_json::json!({ "key": "Bad Key", "name": "Viewer", "permissionKeys": [] }))
            .await;
        assert_eq!(res.status_code(), 400);

        let (k, v) = auth_header(&admin.token);
        let res = request
            .post("/api/internal/roles")
            .add_header(k, v)
            .json(&serde_json::json!({ "key": "viewer", "name": "Viewer", "permissionKeys": ["no.such.permission"] }))
            .await;
        assert_eq!(res.status_code(), 400);

        let (k, v) = auth_header(&admin.token);
        let res = request
            .post("/api/internal/roles")
            .add_header(k, v)
            .json(&serde_json::json!({ "key": "viewer", "name": "Viewer", "permissionKeys": ["core.iam.users.read"] }))
            .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        let role: RoleResponse = serde_json::from_str(&res.text()).unwrap();

        let viewer = prepare_data::init_user_login(&request, &ctx, "viewer@example.com", "viewer").await;
        let (k, v) = auth_header(&viewer.token);
        assert_eq!(request.get("/api/internal/users").add_header(k, v).await.status_code(), 200);
        let (k, v) = auth_header(&viewer.token);
        assert_eq!(request.get("/api/internal/roles").add_header(k, v).await.status_code(), 403);

        // Deactivating a role withdraws its permissions.
        let (k, v) = auth_header(&admin.token);
        let res = request
            .patch(&format!("/api/internal/roles/{}", role.id))
            .add_header(k, v)
            .json(&serde_json::json!({ "isActive": false }))
            .await;
        assert_eq!(res.status_code(), 200);
        let (k, v) = auth_header(&viewer.token);
        assert_eq!(request.get("/api/internal/users").add_header(k, v).await.status_code(), 403);
    })
    .await;
}
