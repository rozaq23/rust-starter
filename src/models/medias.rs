//! Media library: uploaded files, stored on the server disk or in an S3-compatible
//! bucket (Pengaturan > Penyimpanan). Each row remembers its driver, so switching the
//! setting never breaks older files.

use std::{path::PathBuf, sync::Arc};

use loco_rs::{
    model::query::{self, PageResponse, PaginationQuery},
    prelude::*,
    storage::{drivers::aws, Storage},
};
use sea_orm::{
    sea_query::{Expr, ExprTrait, Func},
    ActiveValue, QueryOrder,
};
use serde::Deserialize;

pub use super::_entities::medias::{self, ActiveModel, Entity, Model};
use super::app_settings;

pub type Medias = Entity;

const MAX_PAGE_SIZE: u64 = 100;

/// Accepted files: `(extension, content type)`. No SVG: it can carry scripts.
pub const ALLOWED: &[(&str, &str)] = &[
    ("jpg", "image/jpeg"),
    ("jpeg", "image/jpeg"),
    ("png", "image/png"),
    ("webp", "image/webp"),
    ("gif", "image/gif"),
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
    let s3 = values.s3().unwrap_or_else(|| app_settings::S3Settings {
        endpoint: String::new(),
        region: String::new(),
        bucket: String::new(),
        access_key: String::new(),
        secret_key: String::new(),
    });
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
    let driver = if values.s3().is_some() { "s3" } else { "local" };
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

    /// Store an upload and record it.
    ///
    /// # Errors
    /// `BadRequest` for a disallowed type or a file over the size limit; storage failure.
    pub async fn upload(
        ctx: &AppContext,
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
        let driver = if values.s3().is_some() { "s3" } else { "local" };
        let key = format!("{}.{ext}", loco_rs::hash::random_string(32));
        storage_for(ctx, driver, &values)?
            .upload(&path_of(&key), &bytes)
            .await
            .map_err(|e| Error::BadRequest(format!("File gagal disimpan: {e}")))?;
        let name: String = file_name.trim().chars().take(200).collect();
        let media = ActiveModel {
            name: ActiveValue::Set(name),
            storage_key: ActiveValue::Set(key),
            content_type: ActiveValue::Set((*content_type).to_string()),
            size_bytes: ActiveValue::Set(i64::try_from(bytes.len()).unwrap_or(i64::MAX)),
            driver: ActiveValue::Set(driver.to_string()),
            uploaded_by: ActiveValue::Set(Some(uploaded_by.to_string())),
            ..Default::default()
        }
        .insert(&ctx.db)
        .await?;
        Ok(media)
    }

    /// The file's bytes, from the storage it was written to.
    ///
    /// # Errors
    /// `NotFound` when the file is gone; storage misconfiguration.
    // ponytail: the whole file passes through the server; redirect to a presigned S3 URL
    // if large downloads become a load problem.
    pub async fn read(&self, ctx: &AppContext) -> Result<Vec<u8>> {
        let values = app_settings::Model::current(ctx).await?;
        storage_for(ctx, &self.driver, &values)?
            .download(&path_of(&self.storage_key))
            .await
            .map_err(|_| Error::NotFound)
    }

    /// Delete the file and its record.
    ///
    /// # Errors
    /// Database failure. A file that cannot be removed from storage is logged and left.
    pub async fn remove(self, ctx: &AppContext) -> Result<()> {
        let values = app_settings::Model::current(ctx).await?;
        let removed = match storage_for(ctx, &self.driver, &values) {
            Ok(store) => store
                .delete(&path_of(&self.storage_key))
                .await
                .map_err(|e| e.to_string()),
            Err(e) => Err(e.to_string()),
        };
        if let Err(error) = removed {
            tracing::warn!(key = self.storage_key, error, "media file left in storage");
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
