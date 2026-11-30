use loco_rs::schema::*;
use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, m: &SchemaManager) -> Result<(), DbErr> {
        // A log: rows outlive the sender, address and user they mention, so those are plain
        // ids (no foreign keys) and `recipient` keeps the name shown in Riwayat.
        create_table(
            m,
            "notification_deliveries",
            &[
                ("id", ColType::PkAuto),
                ("pid", ColType::UuidUniq),
                ("event_key", ColType::String),
                ("channel", ColType::String),
                ("recipient", ColType::String),
                ("target", ColType::String),
                ("thread_id", ColType::StringNull),
                ("title", ColType::String),
                ("body", ColType::TextNull),
                ("link", ColType::StringNull),
                ("status", ColType::String),
                ("error", ColType::TextNull),
                ("sent_at", ColType::TimestampWithTimeZoneNull),
                ("sender_id", ColType::BigIntegerNull),
                ("address_id", ColType::BigIntegerNull),
                ("user_id", ColType::BigIntegerNull),
            ],
            &[],
        )
        .await?;
        m.create_index(
            Index::create()
                .name("idx-notification_deliveries-created_at")
                .table(Alias::new("notification_deliveries"))
                .col(Alias::new("created_at"))
                .to_owned(),
        )
        .await
    }

    async fn down(&self, m: &SchemaManager) -> Result<(), DbErr> {
        drop_table(m, "notification_deliveries").await
    }
}
