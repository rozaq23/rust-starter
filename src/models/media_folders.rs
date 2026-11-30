//! Folders of the media library. A folder is its full path (`/Marketing/2026`); a file
//! lives in one (`medias.folder`, `/` = top level) and is addressed as folder + name, so a
//! name is used once per folder, by a file or a subfolder. A folder's parent always exists.

use std::collections::HashSet;

use loco_rs::prelude::*;
use sea_orm::{sea_query::Expr, ActiveValue, ConnectionTrait, QueryOrder, TransactionTrait};

pub use super::_entities::media_folders::{self, ActiveModel, Entity, Model};
use super::{_entities::medias::Column as MediaColumn, medias};

pub type MediaFolders = Entity;

/// The top-level folder. It has no row.
pub const ROOT: &str = "/";

#[must_use]
pub fn join(folder: &str, name: &str) -> String {
    if folder == ROOT {
        format!("/{name}")
    } else {
        format!("{folder}/{name}")
    }
}

/// `/a/b.pdf` → (`/a`, `b.pdf`); `None` for the root or a malformed path.
#[must_use]
pub fn split(path: &str) -> Option<(&str, &str)> {
    let (parent, name) = path.rsplit_once('/')?;
    if name.is_empty() {
        return None;
    }
    Some((if parent.is_empty() { ROOT } else { parent }, name))
}

/// `path` is `folder` itself or somewhere inside it.
#[must_use]
pub fn is_within(path: &str, folder: &str) -> bool {
    folder == ROOT
        || path
            .strip_prefix(folder)
            .is_some_and(|rest| rest.is_empty() || rest.starts_with('/'))
}

/// A file or folder name as a user typed it.
///
/// # Errors
/// `BadRequest` for an empty name, one with a slash, or one over 200 characters.
pub fn clean_name(name: &str) -> Result<String> {
    let name = name.trim();
    if name.is_empty()
        || name == "."
        || name == ".."
        || name
            .chars()
            .any(|c| c == '/' || c == '\\' || c.is_control())
    {
        return Err(Error::BadRequest(
            "Nama tidak boleh kosong atau berisi / dan \\.".into(),
        ));
    }
    if name.chars().count() > 200 {
        return Err(Error::BadRequest("Nama maksimal 200 karakter.".into()));
    }
    Ok(name.to_string())
}

/// `logo.png` → `logo (1).png`, `logo (2).png`, … until unused.
#[must_use]
pub fn free_name(name: &str, taken: &HashSet<String>) -> String {
    if !taken.contains(name) {
        return name.to_string();
    }
    let (stem, ext) = match name.rsplit_once('.') {
        Some((s, e)) if !s.is_empty() => (s, format!(".{e}")),
        _ => (name, String::new()),
    };
    (1..)
        .map(|n| format!("{stem} ({n}){ext}"))
        .find(|candidate| !taken.contains(candidate))
        .unwrap_or_default()
}

/// What a path points at.
pub enum Entry {
    Folder(Model),
    File(medias::Model),
}

impl Model {
    /// Every folder, parents before their children.
    ///
    /// # Errors
    /// Database failure.
    pub async fn all<C: ConnectionTrait>(db: &C) -> Result<Vec<Self>> {
        Ok(Entity::find()
            .order_by_asc(media_folders::Column::Path)
            .all(db)
            .await?)
    }

    /// `folder` and every folder inside it.
    async fn subtree<C: ConnectionTrait>(db: &C, folder: &str) -> Result<Vec<Self>> {
        // ponytail: filters every folder in memory; add a `parent` column if folders reach the thousands.
        Ok(Self::all(db)
            .await?
            .into_iter()
            .filter(|f| is_within(&f.path, folder))
            .collect())
    }

    /// Names used directly inside `folder`, by files and subfolders.
    async fn taken<C: ConnectionTrait>(db: &C, folder: &str) -> Result<HashSet<String>> {
        let mut taken: HashSet<String> = medias::Entity::find()
            .filter(MediaColumn::Folder.eq(folder))
            .all(db)
            .await?
            .into_iter()
            .map(|m| m.name)
            .collect();
        taken.extend(Self::all(db).await?.iter().filter_map(|f| {
            let (parent, name) = split(&f.path)?;
            (parent == folder).then(|| name.to_string())
        }));
        Ok(taken)
    }

    /// A free name for `name` inside `folder`.
    ///
    /// # Errors
    /// `BadRequest` when the folder does not exist or the name is invalid.
    pub async fn place<C: ConnectionTrait>(db: &C, folder: &str, name: &str) -> Result<String> {
        if folder != ROOT
            && Entity::find()
                .filter(media_folders::Column::Path.eq(folder))
                .one(db)
                .await?
                .is_none()
        {
            return Err(Error::BadRequest("Folder tujuan tidak ditemukan.".into()));
        }
        Ok(free_name(
            &clean_name(name)?,
            &Self::taken(db, folder).await?,
        ))
    }

    /// # Errors
    /// `NotFound` when nothing lives at `path`.
    pub async fn find_entry<C: ConnectionTrait>(db: &C, path: &str) -> Result<Entry> {
        if let Some(folder) = Entity::find()
            .filter(media_folders::Column::Path.eq(path))
            .one(db)
            .await?
        {
            return Ok(Entry::Folder(folder));
        }
        let (folder, name) = split(path).ok_or(Error::NotFound)?;
        medias::Entity::find()
            .filter(MediaColumn::Folder.eq(folder))
            .filter(MediaColumn::Name.eq(name))
            .one(db)
            .await?
            .map(Entry::File)
            .ok_or(Error::NotFound)
    }

    /// Create a folder inside `parent`; returns its path.
    ///
    /// # Errors
    /// `BadRequest` for a missing parent or an invalid name.
    pub async fn create(db: &DatabaseConnection, parent: &str, name: &str) -> Result<String> {
        let path = join(parent, &Self::place(db, parent, name).await?);
        ActiveModel {
            path: ActiveValue::Set(path.clone()),
            ..Default::default()
        }
        .insert(db)
        .await?;
        Ok(path)
    }

    /// Rename a file or folder; returns its new path. A file keeps its extension.
    ///
    /// # Errors
    /// `NotFound`; `BadRequest` for an invalid name.
    pub async fn rename(db: &DatabaseConnection, path: &str, name: &str) -> Result<String> {
        let name = clean_name(name)?;
        match Self::find_entry(db, path).await? {
            Entry::File(file) => {
                let name = keep_extension(&file.name, &name);
                if name == file.name {
                    return Ok(path.to_string());
                }
                let name = free_name(&name, &Self::taken(db, &file.folder).await?);
                let new_path = join(&file.folder, &name);
                let mut file = file.into_active_model();
                file.name = ActiveValue::Set(name);
                file.update(db).await?;
                Ok(new_path)
            }
            Entry::Folder(folder) => {
                let (parent, old) = split(&folder.path).ok_or(Error::NotFound)?;
                if name == old {
                    return Ok(path.to_string());
                }
                let new_path = join(parent, &free_name(&name, &Self::taken(db, parent).await?));
                relocate(db, &folder.path, &new_path).await?;
                Ok(new_path)
            }
        }
    }

    /// Move files and folders into `target`. A name already used there gets a number.
    ///
    /// # Errors
    /// `NotFound`; `BadRequest` for a missing target or a folder moved into itself.
    pub async fn move_to(db: &DatabaseConnection, paths: &[String], target: &str) -> Result<()> {
        Self::place(db, target, "x").await?; // the target exists
        for path in paths {
            match Self::find_entry(db, path).await? {
                Entry::File(file) => {
                    if file.folder == target {
                        continue;
                    }
                    let name = free_name(&file.name, &Self::taken(db, target).await?);
                    let mut file = file.into_active_model();
                    file.folder = ActiveValue::Set(target.to_string());
                    file.name = ActiveValue::Set(name);
                    file.update(db).await?;
                }
                Entry::Folder(folder) => {
                    if is_within(target, &folder.path) {
                        return Err(Error::BadRequest(
                            "Folder tidak bisa dipindah ke dalam dirinya sendiri.".into(),
                        ));
                    }
                    let (parent, name) = split(&folder.path).ok_or(Error::NotFound)?;
                    if parent == target {
                        continue;
                    }
                    let to = join(target, &free_name(name, &Self::taken(db, target).await?));
                    relocate(db, &folder.path, &to).await?;
                }
            }
        }
        Ok(())
    }

    /// Copy files and folders (with everything inside) into `target`.
    ///
    /// # Errors
    /// `NotFound`; `BadRequest` for a missing target or a folder copied into itself; storage failure.
    pub async fn copy_to(
        ctx: &AppContext,
        paths: &[String],
        target: &str,
        actor: &str,
    ) -> Result<()> {
        let db = &ctx.db;
        Self::place(db, target, "x").await?; // the target exists
        for path in paths {
            match Self::find_entry(db, path).await? {
                Entry::File(file) => {
                    let name = free_name(&file.name, &Self::taken(db, target).await?);
                    file.duplicate(ctx, target, &name, actor).await?;
                }
                Entry::Folder(folder) => {
                    if is_within(target, &folder.path) {
                        return Err(Error::BadRequest(
                            "Folder tidak bisa disalin ke dalam dirinya sendiri.".into(),
                        ));
                    }
                    let (_, name) = split(&folder.path).ok_or(Error::NotFound)?;
                    let to = join(target, &free_name(name, &Self::taken(db, target).await?));
                    for inner in Self::subtree(db, &folder.path).await? {
                        let copy = format!("{to}{}", &inner.path[folder.path.len()..]);
                        ActiveModel {
                            path: ActiveValue::Set(copy.clone()),
                            ..Default::default()
                        }
                        .insert(db)
                        .await?;
                        for file in medias::Entity::find()
                            .filter(MediaColumn::Folder.eq(&inner.path))
                            .all(db)
                            .await?
                        {
                            let name = file.name.clone();
                            file.duplicate(ctx, &copy, &name, actor).await?;
                        }
                    }
                }
            }
        }
        Ok(())
    }

    /// Delete files and folders (with everything inside). Paths already gone are skipped.
    ///
    /// # Errors
    /// Database failure.
    pub async fn remove_all(ctx: &AppContext, paths: &[String]) -> Result<()> {
        let db = &ctx.db;
        for path in paths {
            match Self::find_entry(db, path).await {
                Err(Error::NotFound) => {}
                Err(e) => return Err(e),
                Ok(Entry::File(file)) => file.remove(ctx).await?,
                Ok(Entry::Folder(folder)) => {
                    let inner: Vec<String> = Self::subtree(db, &folder.path)
                        .await?
                        .into_iter()
                        .map(|f| f.path)
                        .collect();
                    for file in medias::Entity::find()
                        .filter(MediaColumn::Folder.is_in(inner.clone()))
                        .all(db)
                        .await?
                    {
                        file.remove(ctx).await?;
                    }
                    Entity::delete_many()
                        .filter(media_folders::Column::Path.is_in(inner))
                        .exec(db)
                        .await?;
                }
            }
        }
        Ok(())
    }
}

/// `laporan` for `laporan.pdf` becomes `laporan.pdf`: a rename never changes the file type.
fn keep_extension(old: &str, new: &str) -> String {
    let ext = |n: &str| {
        n.rsplit_once('.')
            .map(|(_, e)| e.to_lowercase())
            .unwrap_or_default()
    };
    let old_ext = ext(old);
    if old_ext.is_empty() || ext(new) == old_ext {
        new.to_string()
    } else {
        format!("{new}.{old_ext}")
    }
}

/// Move folder `from` (and everything inside) to path `to`, which must be free.
async fn relocate(db: &DatabaseConnection, from: &str, to: &str) -> Result<()> {
    let txn = db.begin().await?;
    for folder in Model::subtree(&txn, from).await? {
        let new_path = format!("{to}{}", &folder.path[from.len()..]);
        medias::Entity::update_many()
            .col_expr(MediaColumn::Folder, Expr::value(new_path.clone()))
            .filter(MediaColumn::Folder.eq(&folder.path))
            .exec(&txn)
            .await?;
        let mut folder = folder.into_active_model();
        folder.path = ActiveValue::Set(new_path);
        folder.update(&txn).await?;
    }
    txn.commit().await?;
    Ok(())
}

#[async_trait::async_trait]
impl ActiveModelBehavior for ActiveModel {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn paths_and_names() {
        assert_eq!(join(ROOT, "a"), "/a");
        assert_eq!(join("/a", "b.pdf"), "/a/b.pdf");
        assert_eq!(split("/a/b.pdf"), Some(("/a", "b.pdf")));
        assert_eq!(split("/a"), Some((ROOT, "a")));
        assert_eq!(split(ROOT), None);
        assert!(is_within("/a/b", "/a") && is_within("/a", "/a"));
        assert!(!is_within("/ab", "/a"));
        let taken: HashSet<String> = ["logo.png", "logo (1).png", "Docs"]
            .map(String::from)
            .into();
        assert_eq!(free_name("logo.png", &taken), "logo (2).png");
        assert_eq!(free_name("Docs", &taken), "Docs (1)");
        assert_eq!(free_name("new.png", &taken), "new.png");
        assert_eq!(keep_extension("laporan.pdf", "final"), "final.pdf");
        assert_eq!(keep_extension("laporan.pdf", "final.PDF"), "final.PDF");
        assert_eq!(keep_extension("x.png", "x.html"), "x.html.png");
        assert!(clean_name(" a/b ").is_err() && clean_name("..").is_err());
        assert_eq!(clean_name("  Q1  ").unwrap(), "Q1");
    }
}
