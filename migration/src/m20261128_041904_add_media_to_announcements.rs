//! What an announcement's dialog shows above its text: a file from Media (`media_id` is its
//! public id, `media_kind` is `image` or `video`) or a YouTube video (`youtube_id`).

use loco_rs::schema::*;
use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, m: &SchemaManager) -> Result<(), DbErr> {
        add_column(m, "announcements", "media_id", ColType::StringNull).await?;
        add_column(m, "announcements", "media_kind", ColType::StringNull).await?;
        add_column(m, "announcements", "youtube_id", ColType::StringNull).await?;
        Ok(())
    }

    async fn down(&self, m: &SchemaManager) -> Result<(), DbErr> {
        remove_column(m, "announcements", "media_id").await?;
        remove_column(m, "announcements", "media_kind").await?;
        remove_column(m, "announcements", "youtube_id").await?;
        Ok(())
    }
}
