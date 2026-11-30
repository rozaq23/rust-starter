use loco_rs::schema::*;
use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, m: &SchemaManager) -> Result<(), DbErr> {
        create_table(
            m,
            "notification_routes",
            &[("id", ColType::PkAuto), ("event_key", ColType::String)],
            &[("notification_address", "")],
        )
        .await?;
        m.create_index(
            Index::create()
                .name("idx-notification_routes-event-address")
                .table(Alias::new("notification_routes"))
                .col(Alias::new("event_key"))
                .col(Alias::new("notification_address_id"))
                .unique()
                .to_owned(),
        )
        .await
    }

    async fn down(&self, m: &SchemaManager) -> Result<(), DbErr> {
        drop_table(m, "notification_routes").await
    }
}
