use loco_rs::schema::*;
use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, m: &SchemaManager) -> Result<(), DbErr> {
        add_column(m, "users", "whatsapp_number", ColType::StringNull).await?;
        add_column(m, "users", "telegram_chat_id", ColType::StringNull).await?;
        Ok(())
    }

    async fn down(&self, m: &SchemaManager) -> Result<(), DbErr> {
        remove_column(m, "users", "whatsapp_number").await?;
        remove_column(m, "users", "telegram_chat_id").await?;
        Ok(())
    }
}
