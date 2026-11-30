use std::collections::HashSet;

use sea_orm_migration::{prelude::*, sea_orm::ConnectionTrait};

#[derive(DeriveMigrationName)]
pub struct Migration;

/// `logo.png` → `logo (1).png`, `logo (2).png`, … until unused. Same rule as `medias::free_name`.
fn unique_name(name: &str, taken: &HashSet<String>) -> String {
    let (stem, ext) = match name.rsplit_once('.') {
        Some((s, e)) if !s.is_empty() => (s, format!(".{e}")),
        _ => (name, String::new()),
    };
    (1..)
        .map(|n| format!("{stem} ({n}){ext}"))
        .find(|candidate| !taken.contains(candidate))
        .unwrap_or_default()
}

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, m: &SchemaManager) -> Result<(), DbErr> {
        m.alter_table(
            Table::alter()
                .table("medias")
                .add_column(ColumnDef::new("folder").string().not_null().default("/"))
                .to_owned(),
        )
        .await?;

        // Every existing file lands in "/"; a file is addressed by folder + name, so
        // duplicate names there are renamed before the unique index goes on.
        let db = m.get_connection();
        let rows = db
            .query_all(
                &Query::select()
                    .columns(["id", "name"])
                    .from("medias")
                    .order_by("id", Order::Asc)
                    .to_owned(),
            )
            .await?;
        let mut taken = HashSet::new();
        for row in rows {
            let id: i64 = row.try_get("", "id")?;
            let name: String = row.try_get("", "name")?;
            if taken.insert(name.clone()) {
                continue;
            }
            let renamed = unique_name(&name, &taken);
            taken.insert(renamed.clone());
            m.exec_stmt(
                Query::update()
                    .table("medias")
                    .value("name", renamed)
                    .and_where(Expr::col("id").eq(id))
                    .to_owned(),
            )
            .await?;
        }

        m.create_index(
            Index::create()
                .name("idx-medias-folder-name")
                .table("medias")
                .col("folder")
                .col("name")
                .unique()
                .to_owned(),
        )
        .await
    }

    async fn down(&self, m: &SchemaManager) -> Result<(), DbErr> {
        m.drop_index(
            Index::drop()
                .name("idx-medias-folder-name")
                .table("medias")
                .to_owned(),
        )
        .await?;
        m.alter_table(
            Table::alter()
                .table("medias")
                .drop_column("folder")
                .to_owned(),
        )
        .await
    }
}
