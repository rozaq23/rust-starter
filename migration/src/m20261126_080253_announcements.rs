use loco_rs::schema::*;
use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, m: &SchemaManager) -> Result<(), DbErr> {
        create_table(
            m,
            "announcements",
            &[
                ("id", ColType::PkAuto),
                ("pid", ColType::UuidUniq),
                ("title", ColType::String),
                ("body", ColType::TextNull),
                ("level", ColType::String),
                ("role_ids", ColType::Json),
                ("starts_at", ColType::TimestampWithTimeZoneNull),
                ("ends_at", ColType::TimestampWithTimeZoneNull),
                ("created_by", ColType::StringNull),
            ],
            &[],
        )
        .await
    }

    async fn down(&self, m: &SchemaManager) -> Result<(), DbErr> {
        drop_table(m, "announcements").await
    }
}
