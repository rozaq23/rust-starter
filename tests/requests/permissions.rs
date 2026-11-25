use loco_rs::testing::prelude::*;
use serial_test::serial;
use starter::{app::App, views::me::PermissionItem};

use super::prepare_data::{self, auth_header};

#[tokio::test]
#[serial]
async fn catalog_needs_a_permission() {
    request::<App, _, _>(|request, ctx| async move {
        assert_eq!(request.get("/api/permissions").await.status_code(), 401);

        let employee = prepare_data::init_employee(&request, &ctx).await;
        let (k, v) = auth_header(&employee.token);
        assert_eq!(
            request
                .get("/api/permissions")
                .add_header(k, v)
                .await
                .status_code(),
            403
        );

        let admin = prepare_data::init_admin(&request, &ctx).await;
        for path in ["/api/permissions", "/api/features", "/api/menu-catalog"] {
            let (k, v) = auth_header(&admin.token);
            assert_eq!(
                request.get(path).add_header(k, v).await.status_code(),
                200,
                "{path}"
            );
        }
        let (k, v) = auth_header(&admin.token);
        let items: Vec<PermissionItem> = serde_json::from_str(
            &request
                .get("/api/permissions")
                .add_header(k, v)
                .await
                .text(),
        )
        .unwrap();
        assert!(items.iter().any(|p| p.key == "iam.role.assign"));
    })
    .await;
}
