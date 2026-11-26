use loco_rs::schema::*;
use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, m: &SchemaManager) -> Result<(), DbErr> {
        create_table(
            m,
            "app_settings",
            &[
                ("id", ColType::PkAuto),
                ("group", ColType::String),
                ("key", ColType::String),
                ("value", ColType::Json),
            ],
            &[],
        )
        .await?;
        // One row per setting. Rows exist only for values an admin changed; the
        // defaults live in the catalog (src/models/app_settings.rs).
        m.create_index(
            Index::create()
                .name("idx-app_settings-group-key")
                .table(Alias::new("app_settings"))
                .col(Alias::new("group"))
                .col(Alias::new("key"))
                .unique()
                .to_owned(),
        )
        .await
    }

    async fn down(&self, m: &SchemaManager) -> Result<(), DbErr> {
        drop_table(m, "app_settings").await
    }
}
