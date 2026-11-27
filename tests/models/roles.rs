use loco_rs::testing::prelude::*;
use serial_test::serial;
use starter::{
    app::App,
    models::{roles, users},
};

/// The demo fixtures load, and each demo user gets exactly what its role promises.
#[tokio::test]
#[serial]
async fn demo_seed_grants_the_expected_permissions() {
    let boot = boot_test::<App>().await.unwrap();
    seed::<App>(&boot.app_context).await.unwrap();
    let db = &boot.app_context.db;

    let perms = |email: &'static str| async move {
        let user = users::Model::find_by_email(db, email).await.unwrap();
        user.permissions(db).await.unwrap()
    };

    assert!(perms("superadmin@example.com").await.super_admin);

    let admin = perms("administrator@example.com").await;
    assert!(!admin.super_admin);
    assert!(admin.can("core.iam.roles.delete"));

    let manager = perms("manager@example.com").await;
    assert!(manager.can("core.iam.users.create") && manager.can("core.iam.roles.assign"));
    assert!(!manager.can("core.iam.users.delete") && !manager.can("core.iam.roles.create"));

    let viewer = perms("viewer@example.com").await;
    assert!(viewer.can("core.iam.users.read") && !viewer.can("core.iam.users.update"));

    assert!(perms("employee@example.com").await.keys().is_empty());

    let disabled = users::Model::find_by_email(db, "nonaktif@example.com")
        .await
        .unwrap();
    assert!(!disabled.is_active);
    assert!(disabled.verify_password("12341234"));
}

/// Seeding skips model validation, so check every fixture key against the catalog here.
#[tokio::test]
#[serial]
async fn demo_roles_only_use_known_permissions() {
    let boot = boot_test::<App>().await.unwrap();
    seed::<App>(&boot.app_context).await.unwrap();

    for role in roles::Model::list_all(&boot.app_context.db).await.unwrap() {
        for key in role.permission_keys() {
            assert!(
                key == roles::WILDCARD || roles::PERMISSIONS.iter().any(|(k, _)| *k == key),
                "role `{}` has unknown permission `{key}`",
                role.key
            );
        }
    }
}
