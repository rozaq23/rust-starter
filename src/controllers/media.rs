//! Media library (`/api/internal/media`).

use axum::http::header;
use loco_rs::prelude::*;
use serde::Deserialize;
use serde_json::json;

use crate::{
    controllers::access,
    dtos::common::Page,
    models::medias::{self, ListParams},
    views::media::MediaResponse,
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

/// Multipart upload with one `file` field.
#[debug_handler]
async fn upload(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    mut multipart: Multipart,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.content.media.create").await?;
    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|_| Error::BadRequest("Unggahan tidak terbaca.".into()))?
    {
        if field.name() != Some("file") {
            continue;
        }
        let name = field.file_name().unwrap_or("file").to_string();
        let bytes = field
            .bytes()
            .await
            .map_err(|_| Error::BadRequest("Unggahan terputus atau terlalu besar.".into()))?;
        let media = medias::Model::upload(&ctx, &name, bytes, &actor.email).await?;
        client
            .audit(
                &ctx,
                Some(&actor.email),
                "media.uploaded",
                Some(&media.name),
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
    let bytes = media.read(&ctx).await?;
    // Only images open inline; everything else is saved, never rendered by the browser.
    let disposition = if media.is_image() && params.download.is_none() {
        "inline"
    } else {
        "attachment"
    };
    let content_disposition = format!(
        "{disposition}; filename=\"{}\"",
        header_file_name(&media.name)
    );
    format::render()
        .header(header::CONTENT_TYPE, media.content_type.as_str())
        .header(header::CONTENT_DISPOSITION, content_disposition.as_str())
        .header(header::CACHE_CONTROL, "public, max-age=86400")
        .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff")
        .response()
        .body(axum::body::Body::from(bytes))
        .map_err(|e| Error::Any(e.into()))
}

#[debug_handler]
async fn remove(
    auth: auth::JWT,
    State(ctx): State<AppContext>,
    client: access::Client,
    Path(id): Path<String>,
) -> Result<Response> {
    let actor = access::authorize(&ctx, &auth, "core.content.media.delete").await?;
    let media = medias::Model::find_by_pid(&ctx.db, &id).await?;
    let name = media.name.clone();
    media.remove(&ctx).await?;
    client
        .audit(&ctx, Some(&actor.email), "media.deleted", Some(&name), None)
        .await?;
    format::json(json!({}))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("api/internal/media/")
        .add("/", get(list))
        .add("/", post(upload))
        .add("/{id}", delete(remove))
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
