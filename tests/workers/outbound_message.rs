use std::collections::BTreeMap;

use loco_rs::testing::prelude::*;
use sea_orm::IntoActiveModel;
use serde_json::json;
use serial_test::serial;
use starter::{
    app::App,
    models::{app_settings, users},
    workers::outbound_message::{chats_for, Chat},
};

#[tokio::test]
#[serial]
async fn chats_need_both_a_gateway_and_the_users_address() {
    let boot = boot_test::<App>().await.unwrap();
    let ctx = &boot.app_context;
    let register = |email: &str| users::RegisterParams {
        name: email.to_string(),
        email: email.to_string(),
        password: "password123".to_string(),
    };
    let user = users::Model::create_with_password(&ctx.db, &register("chat@example.com"))
        .await
        .unwrap()
        .into_active_model()
        .set_contacts(&ctx.db, Some("6281234567890".into()), Some("12345".into()))
        .await
        .unwrap();
    let no_contacts = users::Model::create_with_password(&ctx.db, &register("none@example.com"))
        .await
        .unwrap();

    let values = app_settings::Model::current(ctx).await.unwrap();
    assert!(
        chats_for(&values, &user).is_empty(),
        "no gateway set up yet"
    );

    let changes = BTreeMap::from([
        (
            "notifications.telegram_bot_token".to_string(),
            json!("123:abc"),
        ),
        (
            "notifications.whatsapp_provider".to_string(),
            json!("fonnte"),
        ),
        ("notifications.whatsapp_token".to_string(), json!("tok")),
    ]);
    let changes = app_settings::check_changes(&changes).unwrap();
    let values = app_settings::Model::apply(ctx, changes).await.unwrap();
    assert_eq!(
        chats_for(&values, &user),
        [
            (Chat::Telegram, "12345".to_string()),
            (Chat::WhatsApp, "6281234567890".to_string())
        ]
    );

    assert!(chats_for(&values, &no_contacts).is_empty());
}
