//! Who has read which announcement. A row's `updated_at` is when it was read; an
//! announcement edited after that counts as unread again.

use loco_rs::schema::*;
use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, m: &SchemaManager) -> Result<(), DbErr> {
        create_table(
            m,
            "announcement_reads",
            &[("id", ColType::PkAuto)],
            &[("user", ""), ("announcement", "")],
        )
        .await?;
        // One row per user and announcement.
        m.create_index(
            Index::create()
                .name("idx_announcement_reads_user_announcement")
                .table(Alias::new("announcement_reads"))
                .col(Alias::new("user_id"))
                .col(Alias::new("announcement_id"))
                .unique()
                .to_owned(),
        )
        .await
    }

    async fn down(&self, m: &SchemaManager) -> Result<(), DbErr> {
        drop_table(m, "announcement_reads").await
    }
}
