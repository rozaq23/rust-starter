//! Announcements for signed-in users, optionally only to some roles and only between two
//! moments. Each shows as a dialog on Beranda until read (with an optional image or video), as a
//! strip pinned above every page, or only in the header's list; who has read what is in
//! `announcement_reads`.

use chrono::{DateTime, FixedOffset, Utc};
use loco_rs::prelude::*;
use sea_orm::{ActiveValue, Condition, QueryOrder};
use serde::Deserialize;
use serde_json::json;

pub use super::_entities::announcements::{self, ActiveModel, Entity, Model};
use super::{announcement_reads, medias, roles, users};

pub type Announcements = Entity;

/// Banner styles: `(value, label)`.
pub const LEVELS: &[(&str, &str)] = &[
    ("info", "Info"),
    ("warning", "Peringatan"),
    ("danger", "Penting"),
];

/// How an announcement shows: `(value, label)`. Every live one is also in the header's list.
pub const DISPLAYS: &[(&str, &str)] = &[
    ("dialog", "Dialog di Beranda"),
    ("pinned", "Menetap di atas halaman"),
    ("list", "Hanya di daftar"),
];

fn default_display() -> String {
    "dialog".to_string()
}

/// Body of create and update.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Params {
    pub title: String,
    pub body: Option<String>,
    pub level: String,
    /// One of `DISPLAYS`.
    #[serde(default = "default_display")]
    pub display: String,
    /// Public ids of the roles that see it; empty = everyone.
    #[serde(default)]
    pub role_ids: Vec<String>,
    pub starts_at: Option<DateTime<FixedOffset>>,
    pub ends_at: Option<DateTime<FixedOffset>>,
    /// An image or video from Media (its public id), shown in the dialog.
    pub media_id: Option<String>,
    /// A YouTube link, played in the dialog instead of a Media file.
    pub youtube_url: Option<String>,
}

/// What the dialog shows above the text, resolved from `Params` while checking it.
#[derive(Debug, Default)]
struct Attachment {
    media: Option<(String, &'static str)>,
    youtube_id: Option<String>,
}

/// The 11-character video id of a YouTube link (`watch?v=`, `youtu.be/`, `shorts/`, `embed/`).
#[must_use]
pub fn youtube_id(url: &str) -> Option<String> {
    let url = url.trim();
    let rest = url
        .strip_prefix("https://")
        .or_else(|| url.strip_prefix("http://"))
        .unwrap_or(url);
    let rest = rest
        .strip_prefix("www.")
        .or_else(|| rest.strip_prefix("m."))
        .unwrap_or(rest);
    let id = if let Some(r) = rest.strip_prefix("youtu.be/") {
        r
    } else if let Some(query) = rest.strip_prefix("youtube.com/watch?") {
        query.split('&').find_map(|kv| kv.strip_prefix("v="))?
    } else {
        rest.strip_prefix("youtube.com/shorts/")
            .or_else(|| rest.strip_prefix("youtube.com/embed/"))?
    };
    let id: String = id
        .chars()
        .take_while(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .collect();
    (id.len() == 11).then_some(id)
}

impl Params {
    /// # Errors
    /// A message for the admin.
    async fn check(&self, db: &DatabaseConnection) -> Result<Attachment> {
        let title = self.title.trim().chars().count();
        if !(3..=120).contains(&title) {
            return Err(Error::BadRequest("Judul 3–120 karakter.".into()));
        }
        if self
            .body
            .as_deref()
            .is_some_and(|b| b.chars().count() > 2000)
        {
            return Err(Error::BadRequest("Isi maksimal 2000 karakter.".into()));
        }
        if !LEVELS.iter().any(|(v, _)| *v == self.level) {
            return Err(Error::BadRequest("Jenis pengumuman tidak dikenal.".into()));
        }
        if !DISPLAYS.iter().any(|(v, _)| *v == self.display) {
            return Err(Error::BadRequest("Cara tampil tidak dikenal.".into()));
        }
        if let (Some(start), Some(end)) = (self.starts_at, self.ends_at) {
            if end <= start {
                return Err(Error::BadRequest(
                    "Waktu selesai harus setelah waktu mulai.".into(),
                ));
            }
        }
        if !self.role_ids.is_empty()
            && roles::Model::ids_for_pids(db, &self.role_ids)
                .await
                .is_err()
        {
            return Err(Error::BadRequest("Ada peran yang tidak ditemukan.".into()));
        }
        let media_id = self.media_id.as_deref().filter(|m| !m.is_empty());
        let youtube = self
            .youtube_url
            .as_deref()
            .map(str::trim)
            .filter(|u| !u.is_empty());
        if media_id.is_some() && youtube.is_some() {
            return Err(Error::BadRequest(
                "Pilih salah satu: file dari Media atau link YouTube.".into(),
            ));
        }
        let mut attachment = Attachment::default();
        if let Some(id) = media_id {
            let media = medias::Model::find_by_pid(db, id)
                .await
                .map_err(|_| Error::BadRequest("File Media tidak ditemukan.".into()))?;
            let kind = if media.content_type.starts_with("image/") {
                "image"
            } else if media.content_type.starts_with("video/") {
                "video"
            } else {
                return Err(Error::BadRequest(
                    "File Media harus berupa gambar atau video.".into(),
                ));
            };
            attachment.media = Some((media.pid.to_string(), kind));
        }
        if let Some(url) = youtube {
            attachment.youtube_id =
                Some(youtube_id(url).ok_or_else(|| {
                    Error::BadRequest("Link YouTube tidak dikenali.".to_string())
                })?);
        }
        Ok(attachment)
    }

    fn apply_to(&self, model: &mut ActiveModel, attachment: Attachment) {
        model.title = ActiveValue::Set(self.title.trim().to_string());
        model.body = ActiveValue::Set(
            self.body
                .as_deref()
                .map(str::trim)
                .filter(|b| !b.is_empty())
                .map(str::to_string),
        );
        model.level = ActiveValue::Set(self.level.clone());
        model.display = ActiveValue::Set(self.display.clone());
        model.role_ids = ActiveValue::Set(json!(self.role_ids));
        model.starts_at = ActiveValue::Set(self.starts_at);
        model.ends_at = ActiveValue::Set(self.ends_at);
        let (media_id, media_kind) = attachment.media.unzip();
        model.media_id = ActiveValue::Set(media_id);
        model.media_kind = ActiveValue::Set(media_kind.map(str::to_string));
        model.youtube_id = ActiveValue::Set(attachment.youtube_id);
    }
}

impl Model {
    /// Role pids this announcement is limited to (empty = everyone).
    #[must_use]
    pub fn role_pids(&self) -> Vec<String> {
        serde_json::from_value(self.role_ids.clone()).unwrap_or_default()
    }

    /// # Errors
    /// `BadRequest` for invalid input; database failure.
    pub async fn create(
        db: &DatabaseConnection,
        params: &Params,
        created_by: &str,
    ) -> Result<Self> {
        let attachment = params.check(db).await?;
        let mut model = ActiveModel {
            created_by: ActiveValue::Set(Some(created_by.to_string())),
            ..Default::default()
        };
        params.apply_to(&mut model, attachment);
        Ok(model.insert(db).await?)
    }

    /// # Errors
    /// `BadRequest` for invalid input; database failure.
    pub async fn update_with(self, db: &DatabaseConnection, params: &Params) -> Result<Self> {
        let attachment = params.check(db).await?;
        let mut model = self.into_active_model();
        params.apply_to(&mut model, attachment);
        Ok(model.update(db).await?)
    }

    /// # Errors
    /// `EntityNotFound` for an unknown id.
    pub async fn find_by_pid(db: &DatabaseConnection, pid: &Uuid) -> ModelResult<Self> {
        Entity::find()
            .filter(announcements::Column::Pid.eq(*pid))
            .one(db)
            .await?
            .ok_or(ModelError::EntityNotFound)
    }

    /// Every announcement, newest first (the admin page).
    ///
    /// # Errors
    /// Database failure.
    // ponytail: no paging; add it if announcements number in the hundreds.
    pub async fn list_all(db: &DatabaseConnection) -> ModelResult<Vec<Self>> {
        Ok(Entity::find()
            .order_by_desc(announcements::Column::Id)
            .all(db)
            .await?)
    }

    /// Read once `read_at` is at or after the last edit: an edited announcement is new again.
    #[must_use]
    pub fn is_read(&self, read_at: Option<&DateTimeWithTimeZone>) -> bool {
        read_at.is_some_and(|at| *at >= self.updated_at)
    }

    /// What `user` sees now, each with whether they have read it.
    ///
    /// # Errors
    /// Database failure.
    pub async fn active_for_user(
        db: &DatabaseConnection,
        user: &users::Model,
    ) -> ModelResult<Vec<(Self, bool)>> {
        let role_pids: Vec<String> = user
            .roles(db)
            .await?
            .iter()
            .map(|r| r.pid.to_string())
            .collect();
        let live = Self::active_for(db, &role_pids).await?;
        let ids: Vec<i64> = live.iter().map(|a| a.id).collect();
        let read = announcement_reads::Model::read_at(db, user.id, &ids).await?;
        Ok(live
            .into_iter()
            .map(|a| {
                let is_read = a.is_read(read.get(&a.id));
                (a, is_read)
            })
            .collect())
    }

    /// What a user with these role pids sees now.
    ///
    /// # Errors
    /// Database failure.
    pub async fn active_for(
        db: &DatabaseConnection,
        role_pids: &[String],
    ) -> ModelResult<Vec<Self>> {
        let now = Utc::now();
        let live = Entity::find()
            .filter(
                Condition::all()
                    .add(
                        Condition::any()
                            .add(announcements::Column::StartsAt.is_null())
                            .add(announcements::Column::StartsAt.lte(now)),
                    )
                    .add(
                        Condition::any()
                            .add(announcements::Column::EndsAt.is_null())
                            .add(announcements::Column::EndsAt.gt(now)),
                    ),
            )
            .order_by_desc(announcements::Column::Id)
            .all(db)
            .await?;
        // Role targeting is checked here, not in SQL: JSON queries differ between
        // SQLite and Postgres, and only live announcements (a handful) get this far.
        Ok(live
            .into_iter()
            .filter(|a| {
                let targets = a.role_pids();
                targets.is_empty() || targets.iter().any(|t| role_pids.contains(t))
            })
            .collect())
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
        if self.updated_at.is_unchanged() {
            let mut this = self;
            this.updated_at = ActiveValue::Set(Utc::now().into());
            return Ok(this);
        }
        Ok(self)
    }
}

#[cfg(test)]
mod tests {
    use super::youtube_id;

    #[test]
    fn youtube_links_give_their_video_id() {
        for url in [
            "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
            "https://youtube.com/watch?feature=share&v=dQw4w9WgXcQ&t=10",
            "https://youtu.be/dQw4w9WgXcQ?si=abc",
            "youtube.com/shorts/dQw4w9WgXcQ",
            "https://www.youtube.com/embed/dQw4w9WgXcQ",
        ] {
            assert_eq!(youtube_id(url).as_deref(), Some("dQw4w9WgXcQ"), "{url}");
        }
        for url in [
            "https://vimeo.com/123",
            "https://youtu.be/short",
            "dQw4w9WgXcQ",
        ] {
            assert_eq!(youtube_id(url), None, "{url}");
        }
    }
}
