use loco_rs::schema::*;
use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, m: &SchemaManager) -> Result<(), DbErr> {
        create_table(
            m,
            "audit_logs",
            &[
                ("id", ColType::PkAuto),
                ("pid", ColType::UuidUniq),
                ("actor_email", ColType::StringNull),
                ("action", ColType::String),
                ("target", ColType::StringNull),
                ("details", ColType::JsonNull),
                ("ip_address", ColType::StringNull),
                ("user_agent", ColType::StringNull),
            ],
            &[],
        )
        .await
    }

    async fn down(&self, m: &SchemaManager) -> Result<(), DbErr> {
        drop_table(m, "audit_logs").await
    }
}
