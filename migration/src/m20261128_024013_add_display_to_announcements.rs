//! How an announcement shows: `dialog` on Beranda until read, or `list` (only in the
//! header's announcement list). Existing ones become dialogs.

use loco_rs::schema::*;
use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, m: &SchemaManager) -> Result<(), DbErr> {
        add_column(
            m,
            "announcements",
            "display",
            ColType::StringWithDefault("dialog".to_string()),
        )
        .await?;
        Ok(())
    }

    async fn down(&self, m: &SchemaManager) -> Result<(), DbErr> {
        remove_column(m, "announcements", "display").await?;
        Ok(())
    }
}
