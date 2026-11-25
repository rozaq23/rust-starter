use loco_rs::{boot::run_task, task, testing::prelude::*};
use serial_test::serial;
use starter::{
    app::App,
    models::{roles, users},
};

fn vars(email: &str, role: Option<&str>) -> task::Vars {
    let mut args = vec![
        ("email".to_string(), email.to_string()),
        ("name".to_string(), "Test User".to_string()),
        ("password".to_string(), "securepassword".to_string()),
    ];
    if let Some(role) = role {
        args.push(("role".to_string(), role.to_string()));
    }
    task::Vars::from_cli_args(args)
}

#[tokio::test]
#[serial]
async fn test_can_run_user_create() {
    let boot = boot_test::<App>().await.unwrap();
    let db = &boot.app_context.db;

    run_task::<App>(
        &boot.app_context,
        Some(&"user:create".to_string()),
        &vars("a@example.com", None),
    )
    .await
    .unwrap();
    let user = users::Model::find_by_email(db, "a@example.com")
        .await
        .unwrap();
    assert_eq!(user.roles(db).await.unwrap()[0].key, roles::DEFAULT_ROLE);

    run_task::<App>(
        &boot.app_context,
        Some(&"user:create".to_string()),
        &vars("admin@example.com", Some(roles::SUPER_ADMIN)),
    )
    .await
    .unwrap();
    let admin = users::Model::find_by_email(db, "admin@example.com")
        .await
        .unwrap();
    assert!(admin.permissions(db).await.unwrap().super_admin);
}

#[tokio::test]
#[serial]
async fn test_user_email_already_exists() {
    let boot = boot_test::<App>().await.unwrap();
    seed::<App>(&boot.app_context).await.unwrap();

    let err = run_task::<App>(
        &boot.app_context,
        Some(&"user:create".to_string()),
        &vars("user1@example.com", None),
    )
    .await
    .expect_err("err");
    assert_eq!(
        err.to_string(),
        "Failed to create user. err: Entity already exists"
    );
}

#[tokio::test]
#[serial]
async fn test_unknown_role_is_rejected() {
    let boot = boot_test::<App>().await.unwrap();
    let err = run_task::<App>(
        &boot.app_context,
        Some(&"user:create".to_string()),
        &vars("b@example.com", Some("nope")),
    )
    .await
    .expect_err("err");
    assert_eq!(err.to_string(), "role `nope` does not exist");
}
