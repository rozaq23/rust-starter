//! Media library (`/api/internal/media`).

use axum::http::header;
use loco_rs::prelude::*;
use serde::Deserialize;
use serde_json::json;

use crate::{
    controllers::access,
    dtos::common::Page,
    models::{
        media_folders::{self, ROOT},
        medias::{self, ListParams},
    },
    views::media::{MediaFolderResponse, MediaPath, MediaResponse, MediaTree},
};

#[debug_handler]
async fn list(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    Query(params): Query<ListParams>,
) -> Result<Response> {
    access::authorize(&ctx, &auth, "core.content.media.read").await?;
    let page = medias::Model::list(&ctx.db, &params).await?;
    format::json(Page::<MediaResponse>::from_query(page))
}

/// Every folder and file, for the file manager.
#[debug_handler]
async fn tree(auth: auth::JWT, State(ctx): State<AppContext>) -> Result<Response> {
    access::authorize(&ctx, &auth, "core.content.media.read").await?;
    format::json(MediaTree {
        folders: media_folders::Model::all(&ctx.db)
            .await?
            .into_iter()
            .map(MediaFolderResponse::from)
            .collect(),
        files: medias::Model::all(&ctx.db)
            .await?
            .into_iter()
            .map(MediaResponse::from)
            .collect(),
    })
}

/// Multipart upload: an optional `folder` field (default `/`), then one `file` field.
#[debug_handler]
async fn upload(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    mut multipart: Multipart,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.content.media.create").await?;
    let mut folder = ROOT.to_string();
    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|_| Error::BadRequest("Unggahan tidak terbaca.".into()))?
    {
        if field.name() == Some("folder") {
            folder = field
                .text()
                .await
                .map_err(|_| Error::BadRequest("Folder tidak terbaca.".into()))?;
            continue;
        }
        if field.name() != Some("file") {
            continue;
        }
        let name = field.file_name().unwrap_or("file").to_string();
        let bytes = field
            .bytes()
            .await
            .map_err(|_| Error::BadRequest("Unggahan terputus atau terlalu besar.".into()))?;
        let media = medias::Model::upload(&ctx, &folder, &name, bytes, &actor.email).await?;
        client
            .audit(
                &ctx,
                Some(&actor.email),
                "media.uploaded",
                Some(&media_folders::join(&media.folder, &media.name)),
                None,
            )
            .await?;
        return format::json(MediaResponse::from(media));
    }
    bad_request("Pilih file untuk diunggah.")
}

#[derive(Debug, Deserialize)]
pub struct FileParams {
    pub download: Option<String>,
    /// For images: the width the page shows it at; the smallest WebP version that is at
    /// least that wide is sent. Without it, the full-size WebP.
    pub w: Option<u32>,
}

/// A file name safe inside a quoted `Content-Disposition` value.
fn header_file_name(name: &str) -> String {
    name.chars()
        .map(|c| match c {
            ' ' => ' ',
            '"' | '\\' => '_',
            c if c.is_ascii_graphic() => c,
            _ => '_',
        })
        .collect()
}

/// Public on purpose (`<img>`, shared links); ids are random UUIDs.
#[debug_handler]
async fn file(
    State(ctx): State<AppContext>,
    Path(id): Path<String>,
    Query(params): Query<FileParams>,
) -> Result<Response> {
    let media = medias::Model::find_by_pid(&ctx.db, &id)
        .await
        .map_err(|_| Error::NotFound)?;
    // Shown: a WebP version when the image has them. Downloaded: always the original.
    let (key, content_type) = if params.download.is_none() {
        media.display_key(params.w)
    } else {
        (media.storage_key.clone(), media.content_type.as_str())
    };
    let bytes = media.read_key(&ctx, &key).await?;
    // Images and PDFs open in the browser (the viewer in Media frames them); everything
    // else is saved, never rendered. No upload type can carry a script (see `ALLOWED`).
    let inline = media.opens_inline() && params.download.is_none();
    let content_disposition = format!(
        "{}; filename=\"{}\"",
        if inline { "inline" } else { "attachment" },
        header_file_name(&media.name)
    );
    let mut response = format::render()
        .header(header::CONTENT_TYPE, content_type)
        .header(header::CONTENT_DISPOSITION, content_disposition.as_str())
        .header(header::CACHE_CONTROL, "public, max-age=86400")
        .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff");
    if inline {
        // Set here, the secure-headers middleware leaves these alone: this app's own pages
        // may frame the file, other sites still may not. No `object-src 'none'`: it would
        // stop the browser's PDF viewer.
        response = response
            .header(header::CONTENT_SECURITY_POLICY, "frame-ancestors 'self'")
            .header(header::X_FRAME_OPTIONS, "SAMEORIGIN");
    }
    response
        .response()
        .body(axum::body::Body::from(bytes))
        .map_err(|e| Error::Any(e.into()))
}

#[derive(Debug, Deserialize)]
pub struct CreateFolder {
    pub parent: String,
    pub name: String,
}

#[debug_handler]
async fn create_folder(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Json(params): Json<CreateFolder>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.content.media.create").await?;
    let path = media_folders::Model::create(&ctx.db, &params.parent, &params.name).await?;
    client
        .audit(
            &ctx,
            Some(&actor.email),
            "media.folder_created",
            Some(&path),
            None,
        )
        .await?;
    format::json(MediaPath { path })
}

#[derive(Debug, Deserialize)]
pub struct Rename {
    pub path: String,
    pub name: String,
}

#[debug_handler]
async fn rename(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Json(params): Json<Rename>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.content.media.create").await?;
    let path = media_folders::Model::rename(&ctx.db, &params.path, &params.name).await?;
    client
        .audit(
            &ctx,
            Some(&actor.email),
            "media.renamed",
            Some(&params.path),
            Some(json!({ "to": path })),
        )
        .await?;
    format::json(MediaPath { path })
}

#[derive(Debug, Deserialize)]
pub struct Transfer {
    pub paths: Vec<String>,
    pub target: String,
}

#[debug_handler]
async fn move_to(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Json(params): Json<Transfer>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.content.media.create").await?;
    media_folders::Model::move_to(&ctx.db, &params.paths, &params.target).await?;
    client
        .audit(
            &ctx,
            Some(&actor.email),
            "media.moved",
            Some(&params.paths.join(", ")),
            Some(json!({ "to": params.target })),
        )
        .await?;
    format::json(json!({}))
}

#[debug_handler]
async fn copy_to(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Json(params): Json<Transfer>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.content.media.create").await?;
    media_folders::Model::copy_to(&ctx, &params.paths, &params.target, &actor.email).await?;
    client
        .audit(
            &ctx,
            Some(&actor.email),
            "media.copied",
            Some(&params.paths.join(", ")),
            Some(json!({ "to": params.target })),
        )
        .await?;
    format::json(json!({}))
}

#[derive(Debug, Deserialize)]
pub struct Remove {
    pub paths: Vec<String>,
}

/// Delete files and folders (with everything inside).
#[debug_handler]
async fn remove(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Json(params): Json<Remove>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.content.media.delete").await?;
    media_folders::Model::remove_all(&ctx, &params.paths).await?;
    client
        .audit(
            &ctx,
            Some(&actor.email),
            "media.deleted",
            Some(&params.paths.join(", ")),
            None,
        )
        .await?;
    format::json(json!({}))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("api/internal/media/")
        .add("/", get(list))
        .add("/", post(upload))
        .add("/tree", get(tree))
        .add("/folders", post(create_folder))
        .add("/rename", post(rename))
        .add("/move", post(move_to))
        .add("/copy", post(copy_to))
        .add("/delete", post(remove))
}

/// Files live outside the API at a stable address: `/files/{id}` is what `<img>` loads and what
/// "Salin tautan" copies, so it never moves with the internal API. The old address redirects, for
/// links copied before files moved here.
pub fn file_routes() -> Routes {
    Routes::new()
        .add("/files/{id}", get(file))
        .add("/api/media/{id}/file", get(legacy_file))
}

#[debug_handler]
async fn legacy_file(
    Path(id): Path<String>,
    axum::extract::RawQuery(query): axum::extract::RawQuery,
) -> Response {
    let query = query.map(|q| format!("?{q}")).unwrap_or_default();
    axum::response::Redirect::permanent(&format!("/files/{id}{query}")).into_response()
}
