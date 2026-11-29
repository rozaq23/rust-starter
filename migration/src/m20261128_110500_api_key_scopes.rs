//! API keys carry public scopes (`users.read`) instead of internal permission keys, since keys
//! now only work on `/api/v1`. Keys with a permission that has a public counterpart keep
//! working; the others stay listed with no scope (they can do nothing) until revoked.
//! `down` maps the scopes back to the permission keys behind them.

use sea_orm_migration::{
    prelude::*,
    sea_orm::{ConnectionTrait, JsonValue},
};

#[derive(DeriveMigrationName)]
pub struct Migration;

/// `(internal permission, scope)`, as `SCOPES` in `src/models/api_keys.rs` had them.
const MAP: [(&str, &str); 2] = [
    ("core.iam.users.read", "users.read"),
    ("core.iam.users.update", "users.status"),
];

fn up_key(key: &str) -> Option<&'static str> {
    MAP.iter().find(|(p, _)| *p == key).map(|(_, s)| *s)
}

fn down_key(key: &str) -> Option<&'static str> {
    MAP.iter().find(|(_, s)| *s == key).map(|(p, _)| *p)
}

async fn rewrite(
    m: &SchemaManager<'_>,
    map: fn(&str) -> Option<&'static str>,
) -> Result<(), DbErr> {
    let db = m.get_connection();
    let select = Query::select()
        .columns([Alias::new("id"), Alias::new("permission_keys")])
        .from(Alias::new("api_keys"))
        .to_owned();
    for row in db.query_all(&select).await? {
        let id: i32 = row.try_get("", "id")?;
        let stored: JsonValue = row.try_get("", "permission_keys")?;
        let mut keys: Vec<&str> = Vec::new();
        for next in stored
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(JsonValue::as_str)
            .filter_map(map)
        {
            if !keys.contains(&next) {
                keys.push(next);
            }
        }
        let update = Query::update()
            .table(Alias::new("api_keys"))
            .value(Alias::new("permission_keys"), JsonValue::from(keys))
            .and_where(Expr::col(Alias::new("id")).eq(id))
            .to_owned();
        m.exec_stmt(update).await?;
    }
    Ok(())
}

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, m: &SchemaManager) -> Result<(), DbErr> {
        rewrite(m, up_key).await
    }

    async fn down(&self, m: &SchemaManager) -> Result<(), DbErr> {
        rewrite(m, down_key).await
    }
}
