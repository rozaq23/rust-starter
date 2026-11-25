use loco_rs::schema::*;
use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, m: &SchemaManager) -> Result<(), DbErr> {
        add_column(m, "users", "is_active", ColType::BooleanWithDefault(true)).await?;
        add_column(m, "users", "display_name", ColType::StringNull).await?;
        add_column(m, "users", "avatar_key", ColType::StringNull).await?;
        add_column(m, "users", "mfa_secret", ColType::StringNull).await?;
        add_column(
            m,
            "users",
            "mfa_enabled_at",
            ColType::TimestampWithTimeZoneNull,
        )
        .await?;
        add_column(m, "users", "mfa_recovery_codes", ColType::JsonNull).await?;
        Ok(())
    }

    async fn down(&self, m: &SchemaManager) -> Result<(), DbErr> {
        remove_column(m, "users", "is_active").await?;
        remove_column(m, "users", "display_name").await?;
        remove_column(m, "users", "avatar_key").await?;
        remove_column(m, "users", "mfa_secret").await?;
        remove_column(m, "users", "mfa_enabled_at").await?;
        remove_column(m, "users", "mfa_recovery_codes").await?;
        Ok(())
    }
}
