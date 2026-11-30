use loco_rs::schema::*;
use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, m: &SchemaManager) -> Result<(), DbErr> {
        // Deleting a sender that addresses still use is refused in the model.
        create_table(
            m,
            "notification_addresses",
            &[
                ("id", ColType::PkAuto),
                ("pid", ColType::UuidUniq),
                ("name", ColType::String),
                ("target", ColType::String),
                ("thread_id", ColType::StringNull),
                ("active", ColType::Boolean),
            ],
            &[("notification_sender", "")],
        )
        .await
    }

    async fn down(&self, m: &SchemaManager) -> Result<(), DbErr> {
        drop_table(m, "notification_addresses").await
    }
}
