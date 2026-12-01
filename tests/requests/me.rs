use base64::Engine;
use loco_rs::testing::prelude::*;
use serial_test::serial;
use starter::{
    app::App,
    views::{
        me::{Menu, Profile},
        users::PermissionSet,
    },
};

use super::prepare_data::{self, auth_header};

#[tokio::test]
#[serial]
async fn menu_and_permissions_follow_roles() {
    request::<App, _, _>(|request, ctx| async move {
        let employee = prepare_data::init_employee(&request, &ctx).await;
        let (k, v) = auth_header(&employee.token);
        let menu: Menu = serde_json::from_str(
            &request
                .get("/api/internal/me/menu")
                .add_header(k, v)
                .await
                .text(),
        )
        .unwrap();
        // Without permissions nothing is left: Beranda is the rail's logo, not a menu item.
        assert!(menu.sections.is_empty());
        let (k, v) = auth_header(&employee.token);
        let perms: PermissionSet = serde_json::from_str(
            &request
                .get("/api/internal/me/permissions")
                .add_header(k, v)
                .await
                .text(),
        )
        .unwrap();
        assert!(!perms.is_super_admin);
        assert!(perms.permissions.is_empty());

        let admin = prepare_data::init_admin(&request, &ctx).await;
        let (k, v) = auth_header(&admin.token);
        let menu: Menu = serde_json::from_str(
            &request
                .get("/api/internal/me/menu")
                .add_header(k, v)
                .await
                .text(),
        )
        .unwrap();
        let items = &menu.sections[0].items;
        assert_eq!(items.len(), 16);
        let iam = items
            .iter()
            .filter(|i| i.group_label.as_deref() == Some("Identity & Access"));
        assert_eq!(iam.count(), 3);
        let settings = items
            .iter()
            .filter(|i| i.group_label.as_deref() == Some("Pengaturan"));
        // The five settings pages plus API keys and the audit log.
        assert_eq!(settings.count(), 7);
        let notify = items
            .iter()
            .filter(|i| i.group_label.as_deref() == Some("Notifikasi"));
        assert_eq!(notify.count(), 4);
        let (k, v) = auth_header(&admin.token);
        let perms: PermissionSet = serde_json::from_str(
            &request
                .get("/api/internal/me/permissions")
                .add_header(k, v)
                .await
                .text(),
        )
        .unwrap();
        assert!(perms.is_super_admin);
        assert!(perms
            .permissions
            .contains(&"core.iam.users.read".to_string()));
    })
    .await;
}

#[tokio::test]
#[serial]
async fn profile_and_avatar_can_be_updated() {
    request::<App, _, _>(|request, ctx| async move {
        let user = prepare_data::init_employee(&request, &ctx).await;

        let (k, v) = auth_header(&user.token);
        let res = request
            .patch("/api/internal/me/profile")
            .add_header(k, v)
            .json(&serde_json::json!({ "name": "Budi Santoso", "displayName": "Budi" }))
            .await;
        let profile: Profile = serde_json::from_str(&res.text()).unwrap();
        assert_eq!(profile.display_name.as_deref(), Some("Budi"));

        let image = b"\xFF\xD8\xFFfake-jpeg";
        let (k, v) = auth_header(&user.token);
        let res = request
            .put("/api/internal/me/profile/avatar")
            .add_header(k, v)
            .json(&serde_json::json!({
                "imageBase64": base64::engine::general_purpose::STANDARD.encode(image),
                "contentType": "image/jpeg",
            }))
            .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        let profile: Profile = serde_json::from_str(&res.text()).unwrap();
        let url = profile.avatar_url.unwrap();

        // Served publicly (an <img> sends no token).
        let res = request.get(&url).await;
        assert_eq!(res.status_code(), 200);
        assert_eq!(res.as_bytes().as_ref(), image);
        assert_eq!(
            request
                .get("/api/internal/me/avatar/..%2Fsecret.jpg")
                .await
                .status_code(),
            404
        );

        let (k, v) = auth_header(&user.token);
        let res = request
            .put("/api/internal/me/profile/avatar")
            .add_header(k, v)
            .json(&serde_json::json!({ "imageBase64": "AAAA", "contentType": "text/html" }))
            .await;
        assert_eq!(res.status_code(), 400);
    })
    .await;
}
