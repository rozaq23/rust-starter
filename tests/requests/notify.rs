use loco_rs::testing::prelude::*;
use migration::{m20261130_050000_notification_engine_data as engine_data, MigrationTrait, SchemaManager};
use sea_orm::{ActiveModelTrait, ActiveValue, ColumnTrait, EntityTrait, IntoActiveModel, QueryFilter};
use serde_json::json;
use serial_test::serial;
use starter::{
    app::App,
    models::{_entities::app_settings, notification_senders, roles},
};

#[tokio::test]
#[serial]
async fn upgrade_turns_old_settings_into_personal_senders() {
    request::<App, _, _>(|_request, ctx| async move {
        // Boot already ran the migration on an empty install; start over from old settings.
        notification_senders::Entity::delete_many()
            .exec(&ctx.db)
            .await
            .unwrap();
        for (key, value) in [
            ("telegram_bot_token", json!("123:abc")),
            ("whatsapp_provider", json!("fonnte")),
            ("whatsapp_token", json!("tok")),
            ("email_enabled", json!(false)),
        ] {
            app_settings::ActiveModel {
                group: ActiveValue::Set("notifications".into()),
                key: ActiveValue::Set(key.into()),
                value: ActiveValue::Set(value),
                ..Default::default()
            }
            .insert(&ctx.db)
            .await
            .unwrap();
        }
        let role = roles::Model::find_by_key(&ctx.db, roles::DEFAULT_ROLE)
            .await
            .unwrap();
        let mut active = role.into_active_model();
        active.permission_keys =
            ActiveValue::Set(json!(["core.settings.notifications.read", "core.iam.users.read"]));
        active.update(&ctx.db).await.unwrap();

        engine_data::Migration
            .up(&SchemaManager::new(&ctx.db))
            .await
            .unwrap();

        let senders = notification_senders::Entity::find().all(&ctx.db).await.unwrap();
        let by = |provider: &str| {
            senders
                .iter()
                .find(|s| s.provider == provider)
                .unwrap_or_else(|| panic!("no {provider} sender"))
        };
        assert_eq!(senders.len(), 3);
        assert!(!by("smtp").personal);
        assert_eq!(by("smtp").channel, "email");
        assert!(by("telegram").personal);
        assert_eq!(by("telegram").secret, "123:abc");
        assert!(by("fonnte").personal);
        assert_eq!(by("fonnte").channel, "whatsapp");
        assert_eq!(by("fonnte").secret, "tok");
        let left = app_settings::Entity::find()
            .filter(app_settings::Column::Group.eq("notifications"))
            .all(&ctx.db)
            .await
            .unwrap();
        assert!(left.is_empty());

        let role = roles::Model::find_by_key(&ctx.db, roles::DEFAULT_ROLE)
            .await
            .unwrap();
        assert_eq!(
            role.permission_keys(),
            vec![
                "core.notifications.senders.read",
                "core.notifications.addresses.read",
                "core.notifications.routes.read",
                "core.notifications.deliveries.read",
                "core.iam.users.read",
            ]
        );
    })
    .await;
}
