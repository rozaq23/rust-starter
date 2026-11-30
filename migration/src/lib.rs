#![allow(elided_lifetimes_in_paths)]
#![allow(clippy::wildcard_imports)]
pub use sea_orm_migration::prelude::*;
mod m20220101_000001_users;

mod m20261125_062147_roles;
mod m20261125_063037_user_roles;
mod m20261125_063637_sessions;
mod m20261125_064317_add_admin_fields_to_users;
mod m20261126_032644_app_settings;
mod m20261126_050402_add_deleted_at_to_users;
mod m20261126_053759_audit_logs;
mod m20261126_061849_medias;
mod m20261126_072113_add_contacts_to_users;
mod m20261126_072137_notifications;
mod m20261126_080253_announcements;
mod m20261126_082247_api_keys;
mod m20261126_085435_webhooks;
mod m20261126_090224_webhook_deliveries;
mod m20261127_074502_media_folders;
mod m20261127_075216_add_folder_to_medias;
mod m20261128_010000_structured_permission_keys;
mod m20261128_024013_add_display_to_announcements;
mod m20261128_024110_announcement_reads;
mod m20261128_041904_add_media_to_announcements;
mod m20261128_050512_add_dimensions_to_medias;
mod m20261128_110500_api_key_scopes;
mod m20261130_010000_notification_senders;
mod m20261130_020000_notification_addresses;
mod m20261130_030000_notification_routes;
mod m20261130_040000_notification_deliveries;
pub mod m20261130_050000_notification_engine_data;
pub struct Migrator;

#[async_trait::async_trait]
impl MigratorTrait for Migrator {
    fn migrations() -> Vec<Box<dyn MigrationTrait>> {
        vec![
            Box::new(m20220101_000001_users::Migration),
            Box::new(m20261125_062147_roles::Migration),
            Box::new(m20261125_063037_user_roles::Migration),
            Box::new(m20261125_063637_sessions::Migration),
            Box::new(m20261125_064317_add_admin_fields_to_users::Migration),
            Box::new(m20261126_032644_app_settings::Migration),
            Box::new(m20261126_050402_add_deleted_at_to_users::Migration),
            Box::new(m20261126_053759_audit_logs::Migration),
            Box::new(m20261126_061849_medias::Migration),
            Box::new(m20261126_072113_add_contacts_to_users::Migration),
            Box::new(m20261126_072137_notifications::Migration),
            Box::new(m20261126_080253_announcements::Migration),
            Box::new(m20261126_082247_api_keys::Migration),
            Box::new(m20261126_085435_webhooks::Migration),
            Box::new(m20261126_090224_webhook_deliveries::Migration),
            Box::new(m20261127_074502_media_folders::Migration),
            Box::new(m20261127_075216_add_folder_to_medias::Migration),
            Box::new(m20261128_010000_structured_permission_keys::Migration),
            Box::new(m20261128_024013_add_display_to_announcements::Migration),
            Box::new(m20261128_024110_announcement_reads::Migration),
            Box::new(m20261128_041904_add_media_to_announcements::Migration),
            Box::new(m20261128_050512_add_dimensions_to_medias::Migration),
            Box::new(m20261128_110500_api_key_scopes::Migration),
            Box::new(m20261130_010000_notification_senders::Migration),
            Box::new(m20261130_020000_notification_addresses::Migration),
            Box::new(m20261130_030000_notification_routes::Migration),
            Box::new(m20261130_040000_notification_deliveries::Migration),
            Box::new(m20261130_050000_notification_engine_data::Migration),
            // inject-above (do not remove this comment)
        ]
    }
}
