//! Media library: uploaded files, stored on the server disk or in an S3-compatible
//! bucket (Pengaturan > Penyimpanan). Each row remembers its driver, so switching the
//! setting never breaks older files. JPEG, PNG and WebP images also get WebP versions
//! (`media_images`), stored next to the original.

use std::{path::PathBuf, sync::Arc};

use loco_rs::{
    model::query::{self, PageResponse, PaginationQuery},
    prelude::*,
    storage::{drivers::aws, Storage},
};
use sea_orm::{
    sea_query::{Expr, ExprTrait, Func},
    ActiveValue, PaginatorTrait, QueryOrder,
};
use serde::Deserialize;

pub use super::_entities::medias::{self, ActiveModel, Entity, Model};
use super::{app_settings, media_folders, media_images};

pub type Medias = Entity;

const MAX_PAGE_SIZE: u64 = 100;

/// Accepted files: `(extension, content type)`. No SVG: it can carry scripts.
pub const ALLOWED: &[(&str, &str)] = &[
    ("jpg", "image/jpeg"),
    ("jpeg", "image/jpeg"),
    ("png", "image/png"),
    ("webp", "image/webp"),
    ("gif", "image/gif"),
    ("mp4", "video/mp4"),
    ("webm", "video/webm"),
    ("pdf", "application/pdf"),
    ("csv", "text/csv"),
    ("txt", "text/plain"),
    ("zip", "application/zip"),
    (
        "docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ),
    (
        "xlsx",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ),
    (
        "pptx",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ),
];

/// The storage behind a driver name (`local` = `ctx.storage`, `s3` = the bucket in settings).
///
/// # Errors
/// S3 is chosen but its settings are incomplete or invalid.
pub fn storage_for(
    ctx: &AppContext,
    driver: &str,
    values: &app_settings::Values,
) -> Result<Arc<Storage>> {
    if driver != "s3" {
        return Ok(ctx.storage.clone());
    }
    let s3 = values.s3();
    if s3.bucket.is_empty() || s3.access_key.is_empty() || s3.secret_key.is_empty() {
        return Err(Error::BadRequest(
            "Pengaturan S3 belum lengkap (bucket, access key, secret key).".into(),
        ));
    }
    let credentials = aws::Credential {
        key_id: s3.access_key,
        secret_key: s3.secret_key,
        token: None,
    };
    let region = if s3.region.is_empty() {
        "us-east-1"
    } else {
        &s3.region
    };
    let driver = if s3.endpoint.is_empty() {
        aws::with_credentials(&s3.bucket, region, credentials)
    } else {
        aws::with_credentials_and_endpoint(&s3.bucket, region, &s3.endpoint, credentials)
    }
    .map_err(|e| Error::BadRequest(format!("Pengaturan S3 tidak valid: {e}")))?;
    Ok(Arc::new(Storage::single(driver)))
}

/// Write, read back and delete a small file on the storage new uploads go to.
///
/// # Errors
/// A message for the admin describing what failed.
pub async fn check_storage(ctx: &AppContext) -> Result<String> {
    let values = app_settings::Model::current(ctx).await?;
    let driver = values.storage_driver();
    let store = storage_for(ctx, driver, &values)?;
    let path = PathBuf::from("media/.connection-test");
    let failed = |e: loco_rs::storage::StorageError| {
        Error::BadRequest(format!("Uji penyimpanan gagal: {e}"))
    };
    store
        .upload(&path, &axum::body::Bytes::from_static(b"ok"))
        .await
        .map_err(failed)?;
    let _: Vec<u8> = store.download(&path).await.map_err(failed)?;
    store.delete(&path).await.map_err(failed)?;
    Ok(driver.to_string())
}

fn path_of(key: &str) -> PathBuf {
    PathBuf::from("media").join(key)
}

/// Storage key of a WebP version: `abc.jpg` -> `abc-800.webp`, or `abc-full.webp`.
fn version_key(key: &str, width: Option<u32>) -> String {
    let stem = key.rsplit_once('.').map_or(key, |(stem, _)| stem);
    width.map_or_else(
        || format!("{stem}-full.webp"),
        |w| format!("{stem}-{w}.webp"),
    )
}

/// `GET /api/internal/media` query.
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListParams {
    pub page: Option<u64>,
    pub page_size: Option<u64>,
    /// Part of the file name, case-insensitive.
    pub search: Option<String>,
}

impl Model {
    #[must_use]
    pub fn is_image(&self) -> bool {
        self.content_type.starts_with("image/")
    }

    /// The WebP widths this image has, smallest first (empty: no versions).
    fn version_widths(&self) -> Vec<u32> {
        let width = self.width.and_then(|w| u32::try_from(w).ok()).unwrap_or(0);
        media_images::WIDTHS
            .into_iter()
            .filter(|w| *w < width)
            .collect()
    }

    /// The original's key and every version's.
    fn storage_keys(&self) -> Vec<String> {
        let mut keys = vec![self.storage_key.clone()];
        if self.width.is_some() {
            keys.push(version_key(&self.storage_key, None));
            keys.extend(
                self.version_widths()
                    .into_iter()
                    .map(|w| version_key(&self.storage_key, Some(w))),
            );
        }
        keys
    }

    /// What to send for display: the smallest WebP version at least `want` pixels wide, the
    /// full-size WebP, or (for files without versions) the original. `(key, content type)`.
    #[must_use]
    pub fn display_key(&self, want: Option<u32>) -> (String, &str) {
        if self.width.is_none() {
            return (self.storage_key.clone(), &self.content_type);
        }
        let width = want.and_then(|want| self.version_widths().into_iter().find(|w| *w >= want));
        (version_key(&self.storage_key, width), "image/webp")
    }

    /// The browser shows it rather than saving it: images and PDFs.
    #[must_use]
    pub fn opens_inline(&self) -> bool {
        self.is_image() || self.content_type == "application/pdf"
    }

    /// Store an upload in `folder` and record it. A name already used there gets a number.
    ///
    /// # Errors
    /// `BadRequest` for a disallowed type, a file over the size limit or a missing folder;
    /// storage failure.
    pub async fn upload(
        ctx: &AppContext,
        folder: &str,
        file_name: &str,
        bytes: axum::body::Bytes,
        uploaded_by: &str,
    ) -> Result<Self> {
        let values = app_settings::Model::current(ctx).await?;
        let ext = file_name
            .rsplit_once('.')
            .map(|(_, e)| e.to_lowercase())
            .unwrap_or_default();
        let Some((ext, content_type)) = ALLOWED.iter().find(|(e, _)| *e == ext) else {
            return Err(Error::BadRequest(
                "Jenis file tidak diizinkan. Gunakan gambar (JPG, PNG, WebP, GIF), PDF, CSV, TXT, ZIP, atau dokumen Office (DOCX, XLSX, PPTX).".into(),
            ));
        };
        if bytes.is_empty() {
            return Err(Error::BadRequest("File kosong.".into()));
        }
        let max = values.max_upload_bytes();
        if bytes.len() > max {
            return Err(Error::BadRequest(format!(
                "Ukuran file maksimal {} MB.",
                max / 1024 / 1024
            )));
        }
        let name: String = file_name.trim().chars().take(200).collect();
        let name = media_folders::Model::place(&ctx.db, folder, &name).await?;
        Self::store(
            ctx,
            &values,
            folder,
            name,
            ext,
            content_type,
            bytes,
            uploaded_by,
        )
        .await
    }

    /// A copy of this file (its bytes too) named `name` in `folder`, which must be free.
    ///
    /// # Errors
    /// Storage or database failure.
    pub async fn duplicate(
        &self,
        ctx: &AppContext,
        folder: &str,
        name: &str,
        copied_by: &str,
    ) -> Result<Self> {
        let values = app_settings::Model::current(ctx).await?;
        let bytes = self.read(ctx).await?;
        let ext = self.storage_key.rsplit_once('.').map_or("", |(_, e)| e);
        Self::store(
            ctx,
            &values,
            folder,
            name.to_string(),
            ext,
            &self.content_type,
            bytes.into(),
            copied_by,
        )
        .await
    }

    #[allow(clippy::too_many_arguments)]
    async fn store(
        ctx: &AppContext,
        values: &app_settings::Values,
        folder: &str,
        name: String,
        ext: &str,
        content_type: &str,
        bytes: axum::body::Bytes,
        uploaded_by: &str,
    ) -> Result<Self> {
        let driver = values.storage_driver();
        let key = format!("{}.{ext}", loco_rs::hash::random_string(32));
        // Decoded before anything is stored, so a broken image is refused, not kept.
        let processed = if media_images::processable(content_type) {
            let input = bytes.clone();
            // ponytail: resized in the request (a few hundred ms per large photo); move it to a
            // worker if uploads of big batches start timing out.
            let result = tokio::task::spawn_blocking(move || media_images::process(&input))
                .await
                .map_err(|e| Error::Any(e.into()))?;
            Some(result.map_err(|_| Error::BadRequest("Gambar tidak bisa dibaca.".into()))?)
        } else {
            None
        };
        let store = storage_for(ctx, driver, values)?;
        let failed = |e: loco_rs::storage::StorageError| {
            Error::BadRequest(format!("File gagal disimpan: {e}"))
        };
        store.upload(&path_of(&key), &bytes).await.map_err(failed)?;
        let mut size = (None, None);
        if let Some(processed) = processed {
            for (width, webp) in processed.versions {
                store
                    .upload(
                        &path_of(&version_key(&key, width)),
                        &axum::body::Bytes::from(webp),
                    )
                    .await
                    .map_err(failed)?;
            }
            size = (
                Some(i64::from(processed.width)),
                Some(i64::from(processed.height)),
            );
        }
        let media = ActiveModel {
            name: ActiveValue::Set(name),
            folder: ActiveValue::Set(folder.to_string()),
            storage_key: ActiveValue::Set(key),
            content_type: ActiveValue::Set(content_type.to_string()),
            size_bytes: ActiveValue::Set(i64::try_from(bytes.len()).unwrap_or(i64::MAX)),
            driver: ActiveValue::Set(driver.to_string()),
            uploaded_by: ActiveValue::Set(Some(uploaded_by.to_string())),
            width: ActiveValue::Set(size.0),
            height: ActiveValue::Set(size.1),
            ..Default::default()
        }
        .insert(&ctx.db)
        .await?;
        Ok(media)
    }

    /// Every file, for the file manager.
    ///
    /// # Errors
    /// Database failure.
    // ponytail: the whole library in one response; load per folder (`lazy` in the file
    // manager) once it holds tens of thousands of files.
    pub async fn all(db: &DatabaseConnection) -> Result<Vec<Self>> {
        Ok(Entity::find()
            .order_by_asc(medias::Column::Folder)
            .order_by_asc(medias::Column::Name)
            .all(db)
            .await?)
    }

    /// How many files each storage holds: `(local, s3)`.
    ///
    /// # Errors
    /// Database failure.
    pub async fn count_by_driver(db: &DatabaseConnection) -> Result<(u64, u64)> {
        let all = Entity::find().count(db).await?;
        let s3 = Entity::find()
            .filter(medias::Column::Driver.eq("s3"))
            .count(db)
            .await?;
        Ok((all - s3, s3))
    }

    /// Move every file kept in the other storage to the active one. Links do not change
    /// (they use the pid). A file that fails is logged and stays where it was.
    ///
    /// # Errors
    /// The active storage is misconfigured; database failure.
    pub async fn move_to_active(ctx: &AppContext) -> Result<usize> {
        let values = app_settings::Model::current(ctx).await?;
        let active = values.storage_driver();
        let target = storage_for(ctx, active, &values)?;
        let mut moved = 0;
        for media in Entity::find()
            .filter(medias::Column::Driver.ne(active))
            .all(&ctx.db)
            .await?
        {
            let key = media.storage_key.clone();
            let keys = media.storage_keys();
            let result = async {
                let source = storage_for(ctx, &media.driver, &values)?;
                for key in &keys {
                    let bytes: Vec<u8> = source
                        .download(&path_of(key))
                        .await
                        .map_err(|e| Error::Message(e.to_string()))?;
                    target
                        .upload(&path_of(key), &axum::body::Bytes::from(bytes))
                        .await
                        .map_err(|e| Error::Message(e.to_string()))?;
                }
                let mut row = media.into_active_model();
                row.driver = ActiveValue::Set(active.to_string());
                row.update(&ctx.db).await?;
                for key in &keys {
                    if let Err(e) = source.delete(&path_of(key)).await {
                        tracing::warn!(key, error = %e, "moved media file left in the old storage");
                    }
                }
                Ok::<_, Error>(())
            }
            .await;
            match result {
                Ok(()) => moved += 1,
                Err(error) => tracing::warn!(key, %error, "media file not moved"),
            }
        }
        Ok(moved)
    }

    /// The file's bytes, from the storage it was written to.
    ///
    /// # Errors
    /// `NotFound` when the file is gone; storage misconfiguration.
    // ponytail: the whole file passes through the server; redirect to a presigned S3 URL
    // if large downloads become a load problem.
    pub async fn read(&self, ctx: &AppContext) -> Result<Vec<u8>> {
        self.read_key(ctx, &self.storage_key).await
    }

    /// The bytes stored under `key` (the original or one of its versions).
    ///
    /// # Errors
    /// `NotFound` when the file is gone; storage misconfiguration.
    pub async fn read_key(&self, ctx: &AppContext, key: &str) -> Result<Vec<u8>> {
        let values = app_settings::Model::current(ctx).await?;
        storage_for(ctx, &self.driver, &values)?
            .download(&path_of(key))
            .await
            .map_err(|_| Error::NotFound)
    }

    /// Delete the file and its record.
    ///
    /// # Errors
    /// Database failure. A file that cannot be removed from storage is logged and left.
    pub async fn remove(self, ctx: &AppContext) -> Result<()> {
        let values = app_settings::Model::current(ctx).await?;
        match storage_for(ctx, &self.driver, &values) {
            Ok(store) => {
                for key in self.storage_keys() {
                    if let Err(e) = store.delete(&path_of(&key)).await {
                        tracing::warn!(key, error = %e, "media file left in storage");
                    }
                }
            }
            Err(error) => {
                tracing::warn!(key = self.storage_key, %error, "media file left in storage");
            }
        }
        self.delete(&ctx.db).await?;
        Ok(())
    }

    /// # Errors
    /// `EntityNotFound` for an unknown id.
    pub async fn find_by_pid(db: &DatabaseConnection, pid: &str) -> ModelResult<Self> {
        let pid = Uuid::parse_str(pid).map_err(|_| ModelError::EntityNotFound)?;
        Entity::find()
            .filter(medias::Column::Pid.eq(pid))
            .one(db)
            .await?
            .ok_or(ModelError::EntityNotFound)
    }

    /// Newest first.
    ///
    /// # Errors
    /// Database failure.
    pub async fn list(db: &DatabaseConnection, params: &ListParams) -> Result<PageResponse<Self>> {
        let mut condition = sea_orm::Condition::all();
        if let Some(search) = params
            .search
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            // LOWER() LIKE behaves the same on SQLite and Postgres.
            condition = condition.add(
                Expr::expr(Func::lower(Expr::col((Entity, medias::Column::Name))))
                    .like(format!("%{}%", search.to_lowercase()).as_str()),
            );
        }
        let pagination = PaginationQuery {
            page_size: params.page_size.unwrap_or(24).clamp(1, MAX_PAGE_SIZE),
            page: std::cmp::max(params.page.unwrap_or(1), 1),
        };
        let select = Entity::find().order_by_desc(medias::Column::Id);
        query::paginate(db, select, Some(condition), &pagination).await
    }
}

#[async_trait::async_trait]
impl ActiveModelBehavior for ActiveModel {
    async fn before_save<C>(self, _db: &C, insert: bool) -> std::result::Result<Self, DbErr>
    where
        C: ConnectionTrait,
    {
        if insert {
            let mut this = self;
            this.pid = ActiveValue::Set(Uuid::new_v4());
            return Ok(this);
        }
        Ok(self)
    }
}
