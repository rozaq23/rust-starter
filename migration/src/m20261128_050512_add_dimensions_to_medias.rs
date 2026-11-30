//! Pixel size of an uploaded image (null for other files, and for images uploaded before
//! resizing existed). Which WebP versions a file has follows from its width.

use loco_rs::schema::*;
use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, m: &SchemaManager) -> Result<(), DbErr> {
        add_column(m, "medias", "width", ColType::BigIntegerNull).await?;
        add_column(m, "medias", "height", ColType::BigIntegerNull).await?;
        Ok(())
    }

    async fn down(&self, m: &SchemaManager) -> Result<(), DbErr> {
        remove_column(m, "medias", "width").await?;
        remove_column(m, "medias", "height").await?;
        Ok(())
    }
}
