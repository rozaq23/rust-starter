use loco_rs::schema::*;
use sea_orm_migration::{
    prelude::*,
    sea_orm::prelude::{Json, Uuid},
};

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, m: &SchemaManager) -> Result<(), DbErr> {
        create_table(
            m,
            "roles",
            &[
                ("id", ColType::PkAuto),
                // Public id: the API never exposes the integer `id`.
                ("pid", ColType::UuidUniq),
                ("key", ColType::StringUniq),
                ("name", ColType::String),
                ("description", ColType::TextNull),
                ("group_name", ColType::StringNull),
                ("is_active", ColType::Boolean),
                ("is_system", ColType::Boolean),
                ("permission_keys", ColType::Json),
            ],
            &[],
        )
        .await?;

        // Built-in roles every install needs: `super_admin` holds every permission ("*"),
        // `employee` is the default role with none.
        let insert = Query::insert()
            .into_table(Alias::new("roles"))
            .columns([
                Alias::new("pid"),
                Alias::new("key"),
                Alias::new("name"),
                Alias::new("description"),
                Alias::new("group_name"),
                Alias::new("is_active"),
                Alias::new("is_system"),
                Alias::new("permission_keys"),
            ])
            .values_panic([
                Uuid::from_u128(1).into(),
                "super_admin".into(),
                "Super Admin".into(),
                "Full access to everything.".into(),
                "System".into(),
                true.into(),
                true.into(),
                // A real JSON value: Postgres rejects text for a `json` column.
                Json::Array(vec![Json::String("*".into())]).into(),
            ])
            .values_panic([
                Uuid::from_u128(2).into(),
                "employee".into(),
                "Employee".into(),
                "Default role for every user.".into(),
                "System".into(),
                true.into(),
                true.into(),
                Json::Array(vec![]).into(),
            ])
            .to_owned();
        m.exec_stmt(insert).await
    }

    async fn down(&self, m: &SchemaManager) -> Result<(), DbErr> {
        drop_table(m, "roles").await
    }
}
