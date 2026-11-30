//! Application settings an admin can change at runtime.
//!
//! The catalog below defines every setting (group, key, type, default, validation);
//! the `app_settings` table only holds the values an admin changed. Reads go through
//! `ctx.cache` (in-memory in development, Redis in production) and every write
//! invalidates it.

use std::collections::BTreeMap;

use loco_rs::prelude::*;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

pub use super::_entities::app_settings::{self, ActiveModel, Entity, Model};

const CACHE_KEY: &str = "app_settings:values";
/// Writes through the app invalidate at once; the TTL only bounds staleness when the
/// table changes elsewhere (e.g. `cargo loco db seed` while a dev server holds an
/// in-memory cache).
const CACHE_TTL: std::time::Duration = std::time::Duration::from_secs(60);

/// The type of a setting, which also drives the form field in the admin panel.
#[derive(Debug, Clone, Copy)]
pub enum Kind {
    /// `required: false` accepts an empty string ("not set").
    Text {
        max_len: usize,
        required: bool,
    },
    /// A credential: never sent back to the browser; an empty string on update keeps
    /// the stored value.
    Secret {
        max_len: usize,
    },
    Number {
        min: i64,
        max: i64,
    },
    Bool,
    /// `#rrggbb`, or empty for the theme default.
    Color,
    /// The public id of an image in Media, or empty for none.
    Media,
    /// `(value, label)` pairs.
    Select(&'static [(&'static str, &'static str)]),
    /// A colour theme preset: chosen like `Select`, shown as a gallery of previews.
    Theme(&'static [(&'static str, &'static str)]),
}

#[derive(Debug, Clone, Copy)]
pub enum DefaultValue {
    Text(&'static str),
    Number(i64),
    Bool(bool),
}

impl DefaultValue {
    #[must_use]
    pub fn to_json(self) -> Value {
        match self {
            Self::Text(v) => json!(v),
            Self::Number(v) => json!(v),
            Self::Bool(v) => json!(v),
        }
    }
}

/// One setting of the catalog.
#[derive(Debug, Clone, Copy)]
pub struct Definition {
    pub group: &'static str,
    pub key: &'static str,
    pub label: &'static str,
    pub description: &'static str,
    pub kind: Kind,
    pub default: DefaultValue,
}

impl Definition {
    /// `group.key`, the id the API uses.
    #[must_use]
    pub fn id(&self) -> String {
        format!("{}.{}", self.group, self.key)
    }

    /// Check a value against this setting's type and limits.
    ///
    /// # Errors
    /// A message for the admin when the value does not fit.
    pub fn check(&self, value: &Value) -> Result<(), String> {
        let ok = match self.kind {
            Kind::Text { max_len, required } => value.as_str().is_some_and(|s| {
                (!required || !s.trim().is_empty()) && s.chars().count() <= max_len
            }),
            Kind::Secret { max_len } => {
                value.as_str().is_some_and(|s| s.chars().count() <= max_len)
            }
            Kind::Number { min, max } => value.as_i64().is_some_and(|n| (min..=max).contains(&n)),
            Kind::Bool => value.is_boolean(),
            Kind::Color => value.as_str().is_some_and(|s| {
                s.is_empty()
                    || (s.len() == 7
                        && s.starts_with('#')
                        && s[1..].chars().all(|c| c.is_ascii_hexdigit()))
            }),
            Kind::Media => value
                .as_str()
                .is_some_and(|s| s.is_empty() || Uuid::parse_str(s).is_ok()),
            Kind::Select(options) | Kind::Theme(options) => value
                .as_str()
                .is_some_and(|s| options.iter().any(|(v, _)| *v == s)),
        };
        if ok {
            return Ok(());
        }
        Err(match self.kind {
            Kind::Text {
                max_len,
                required: true,
            } => {
                format!("{}: wajib diisi, maksimal {max_len} karakter.", self.label)
            }
            Kind::Text { max_len, .. } | Kind::Secret { max_len } => {
                format!("{}: maksimal {max_len} karakter.", self.label)
            }
            Kind::Number { min, max } => format!("{}: harus angka {min}–{max}.", self.label),
            Kind::Bool => format!("{}: harus ya/tidak.", self.label),
            Kind::Color => format!("{}: warna harus berformat #rrggbb.", self.label),
            Kind::Media => format!("{}: pilih gambar dari Media.", self.label),
            Kind::Select(_) | Kind::Theme(_) => format!("{}: pilihan tidak dikenal.", self.label),
        })
    }
}

/// Groups in display order: `(key, label)`.
pub const GROUPS: &[(&str, &str)] = &[
    ("general", "Umum"),
    ("security", "Keamanan"),
    ("display", "Tampilan"),
    ("email", "Email (SMTP)"),
    ("storage", "Penyimpanan"),
    ("notifications", "Notifikasi"),
];

/// SMTP transport security: `(value, label)`.
/// Where new uploads go: `(value, label)`.
/// Style presets (shape, lines, shadows, type): `(key, name)`. Keys match
/// frontend/src/styles/themes/styles.css; any style combines with any colour theme.
pub const STYLES: &[(&str, &str)] = &[
    ("standar", "Standar"),
    ("brutal", "Brutal"),
    ("lembut", "Lembut"),
    ("terminal", "Terminal"),
    ("editorial", "Editorial"),
    ("ringkas", "Ringkas"),
];

/// Colour theme presets: `(key, name)`. Keys match frontend/src/styles/themes/palettes.css.
pub const THEMES: &[(&str, &str)] = &[
    ("tinta", "Tinta"),
    ("samudra", "Samudra"),
    ("hutan", "Hutan"),
    ("marun", "Marun"),
    ("grafit", "Grafit"),
    ("kunyit", "Kunyit"),
    ("nila", "Nila"),
    ("toska", "Toska"),
    ("lentera", "Lentera"),
    ("anggrek", "Anggrek"),
    ("saga", "Saga"),
    ("bara", "Bara"),
    ("langit", "Langit"),
    ("pasir", "Pasir"),
    ("daun-malam", "Daun Malam"),
    ("kode", "Kode"),
    ("kobalt", "Kobalt"),
    ("senyap", "Senyap"),
    ("korporat", "Korporat"),
    ("emas", "Emas"),
    ("kecubung", "Kecubung"),
    ("klinik", "Klinik"),
    ("violet", "Violet"),
    ("arang", "Arang"),
    ("pucuk", "Pucuk"),
    ("pinus", "Pinus"),
    ("neon", "Neon"),
    ("lavender", "Lavender"),
    ("sinyal", "Sinyal"),
    ("bata", "Bata"),
    ("limau", "Limau"),
    ("jambu", "Jambu"),
    ("batu", "Batu"),
];

/// WhatsApp gateway: `(value, label)`.
pub const WHATSAPP_PROVIDERS: &[(&str, &str)] = &[
    ("off", "Tidak dipakai"),
    ("fonnte", "Fonnte"),
    ("meta", "Meta WhatsApp Cloud API"),
];

pub const STORAGE_DRIVERS: &[(&str, &str)] = &[
    ("local", "Disk server (folder storage/)"),
    (
        "s3",
        "S3 / S3-compatible (AWS, MinIO, Cloudflare R2, Wasabi)",
    ),
];

pub const SMTP_SECURITY_OPTIONS: &[(&str, &str)] = &[
    ("starttls", "STARTTLS (biasanya port 587)"),
    ("tls", "TLS/SSL (biasanya port 465)"),
    ("none", "Tanpa enkripsi (hanya server lokal)"),
];

/// Who must turn on two-factor authentication.
pub const REQUIRE_2FA_OPTIONS: &[(&str, &str)] = &[
    ("off", "Tidak wajib"),
    ("super_admin", "Wajib untuk super admin"),
    ("all", "Wajib untuk semua pengguna"),
];

/// The catalog. Add a row here to add a setting; read it through [`Values`].
pub const CATALOG: &[Definition] = &[
    Definition {
        group: "general",
        key: "app_name",
        label: "Nama aplikasi",
        description: "Tampil di halaman login, judul tab, footer, dan aplikasi authenticator (2FA).",
        kind: Kind::Text {
            max_len: 60,
            required: true,
        },
        default: DefaultValue::Text("Starter Admin"),
    },
    Definition {
        group: "general",
        key: "logo",
        label: "Logo",
        description: "Tampil di sidebar dan halaman login. Pilih gambar persegi dari Media; kosongkan untuk logo bawaan.",
        kind: Kind::Media,
        default: DefaultValue::Text(""),
    },
    Definition {
        group: "general",
        key: "favicon",
        label: "Favicon",
        description: "Ikon di tab browser. Gambar persegi kecil (PNG 64×64 cukup); kosongkan untuk ikon bawaan.",
        kind: Kind::Media,
        default: DefaultValue::Text(""),
    },
    Definition {
        group: "security",
        key: "session_days",
        label: "Lama sesi login (hari)",
        description: "Berapa lama pengguna tetap masuk tanpa login ulang. Berlaku untuk login berikutnya.",
        kind: Kind::Number { min: 1, max: 365 },
        default: DefaultValue::Number(30),
    },
    Definition {
        group: "security",
        key: "impersonation_minutes",
        label: "Lama impersonation (menit)",
        description: "Batas waktu saat admin masuk sebagai pengguna lain.",
        kind: Kind::Number { min: 5, max: 240 },
        default: DefaultValue::Number(30),
    },
    Definition {
        group: "security",
        key: "max_login_attempts",
        label: "Batas percobaan login",
        description: "Salah password atau kode 2FA sebanyak ini mengunci akun sementara.",
        kind: Kind::Number { min: 3, max: 20 },
        default: DefaultValue::Number(5),
    },
    Definition {
        group: "security",
        key: "lockout_minutes",
        label: "Lama kunci (menit)",
        description: "Berapa lama akun terkunci setelah batas percobaan tercapai.",
        kind: Kind::Number { min: 1, max: 1440 },
        default: DefaultValue::Number(15),
    },
    Definition {
        group: "security",
        key: "require_2fa",
        label: "Wajibkan verifikasi dua langkah",
        description: "Pengguna yang wajib tetapi belum mengaktifkan 2FA hanya bisa membuka halaman Keamanan sampai 2FA aktif.",
        kind: Kind::Select(REQUIRE_2FA_OPTIONS),
        default: DefaultValue::Text("off"),
    },
    Definition {
        group: "display",
        key: "timezone",
        label: "Zona waktu",
        description: "Dipakai untuk menampilkan tanggal dan jam di seluruh aplikasi.",
        kind: Kind::Select(&[
            ("Asia/Jakarta", "WIB — Asia/Jakarta"),
            ("Asia/Makassar", "WITA — Asia/Makassar"),
            ("Asia/Jayapura", "WIT — Asia/Jayapura"),
            ("UTC", "UTC"),
        ]),
        default: DefaultValue::Text("Asia/Jakarta"),
    },
    Definition {
        group: "display",
        key: "date_format",
        label: "Format tanggal",
        description: "Cara tanggal ditulis di tabel dan detail.",
        kind: Kind::Select(&[
            ("dd/MM/yyyy", "31/12/2026"),
            ("dd MMM yyyy", "31 Des 2026"),
            ("yyyy-MM-dd", "2026-12-31"),
        ]),
        default: DefaultValue::Text("dd/MM/yyyy"),
    },
    Definition {
        group: "display",
        key: "style",
        label: "Gaya",
        description: "Bentuk tampilan: sudut, garis, bayangan dan huruf. Bisa dipadukan dengan tema warna mana pun.",
        kind: Kind::Theme(STYLES),
        default: DefaultValue::Text("standar"),
    },
    Definition {
        group: "display",
        key: "theme",
        label: "Tema",
        description: "Palet warna seluruh aplikasi untuk semua pengguna. Mode terang atau gelap tetap pilihan masing-masing pengguna.",
        kind: Kind::Theme(THEMES),
        default: DefaultValue::Text("tinta"),
    },
    Definition {
        group: "display",
        key: "primary_color",
        label: "Warna utama",
        description: "Menimpa warna utama tema (tombol, tautan, sorotan). Kosongkan untuk memakai warna tema.",
        kind: Kind::Color,
        default: DefaultValue::Text(""),
    },
    Definition {
        group: "email",
        key: "smtp_host",
        label: "Host SMTP",
        description: "Mis. smtp.gmail.com. Kosongkan untuk memakai konfigurasi server (blok mailer di config/*.yaml).",
        kind: Kind::Text { max_len: 200, required: false },
        default: DefaultValue::Text(""),
    },
    Definition {
        group: "email",
        key: "smtp_port",
        label: "Port SMTP",
        description: "587 untuk STARTTLS, 465 untuk TLS/SSL.",
        kind: Kind::Number { min: 1, max: 65535 },
        default: DefaultValue::Number(587),
    },
    Definition {
        group: "email",
        key: "smtp_security",
        label: "Keamanan koneksi",
        description: "Ikuti petunjuk penyedia email Anda.",
        kind: Kind::Select(SMTP_SECURITY_OPTIONS),
        default: DefaultValue::Text("starttls"),
    },
    Definition {
        group: "email",
        key: "smtp_username",
        label: "Username SMTP",
        description: "Biasanya alamat email akun pengirim. Kosongkan bila server tidak memakai login.",
        kind: Kind::Text { max_len: 200, required: false },
        default: DefaultValue::Text(""),
    },
    Definition {
        group: "email",
        key: "smtp_password",
        label: "Password SMTP",
        description: "Disimpan di server dan tidak pernah ditampilkan lagi. Kosongkan untuk tidak mengubah.",
        kind: Kind::Secret { max_len: 200 },
        default: DefaultValue::Text(""),
    },
    Definition {
        group: "email",
        key: "from_address",
        label: "Alamat pengirim",
        description: "Mis. noreply@perusahaan.com. Wajib bila host SMTP diisi.",
        kind: Kind::Text { max_len: 200, required: false },
        default: DefaultValue::Text(""),
    },
    Definition {
        group: "email",
        key: "from_name",
        label: "Nama pengirim",
        description: "Kosongkan untuk memakai nama aplikasi.",
        kind: Kind::Text { max_len: 100, required: false },
        default: DefaultValue::Text(""),
    },
    Definition {
        group: "storage",
        key: "driver",
        label: "Lokasi penyimpanan",
        description: "Tempat file baru disimpan. File lama tetap dibaca dari lokasi asalnya.",
        kind: Kind::Select(STORAGE_DRIVERS),
        default: DefaultValue::Text("local"),
    },
    Definition {
        group: "storage",
        key: "max_upload_mb",
        label: "Ukuran file maksimal (MB)",
        description: "Batas ukuran satu file di Media.",
        kind: Kind::Number { min: 1, max: 50 },
        default: DefaultValue::Number(10),
    },
    Definition {
        group: "storage",
        key: "s3_endpoint",
        label: "S3 endpoint",
        description: "Kosongkan untuk AWS S3. Isi untuk layanan lain, mis. https://<akun>.r2.cloudflarestorage.com atau http://minio:9000.",
        kind: Kind::Text { max_len: 300, required: false },
        default: DefaultValue::Text(""),
    },
    Definition {
        group: "storage",
        key: "s3_region",
        label: "S3 region",
        description: "Mis. ap-southeast-3 (Jakarta). R2 memakai auto.",
        kind: Kind::Text { max_len: 50, required: false },
        default: DefaultValue::Text("us-east-1"),
    },
    Definition {
        group: "storage",
        key: "s3_bucket",
        label: "S3 bucket",
        description: "Nama bucket yang sudah dibuat.",
        kind: Kind::Text { max_len: 100, required: false },
        default: DefaultValue::Text(""),
    },
    Definition {
        group: "storage",
        key: "s3_access_key",
        label: "S3 access key ID",
        description: "Kunci akses dengan izin baca, tulis, dan hapus di bucket ini saja.",
        kind: Kind::Text { max_len: 200, required: false },
        default: DefaultValue::Text(""),
    },
    Definition {
        group: "storage",
        key: "s3_secret_key",
        label: "S3 secret access key",
        description: "Disimpan di server dan tidak pernah ditampilkan lagi. Kosongkan untuk tidak mengubah.",
        kind: Kind::Secret { max_len: 200 },
        default: DefaultValue::Text(""),
    },
    Definition {
        group: "notifications",
        key: "email_enabled",
        label: "Kirim lewat email",
        description: "Notifikasi juga dikirim ke email pengguna (memakai pengaturan Email).",
        kind: Kind::Bool,
        default: DefaultValue::Bool(true),
    },
    Definition {
        group: "notifications",
        key: "telegram_bot_token",
        label: "Token bot Telegram",
        description: "Dari @BotFather. Kosongkan untuk mematikan Telegram. Pengguna mengisi chat ID-nya sendiri di Profil.",
        kind: Kind::Secret { max_len: 200 },
        default: DefaultValue::Text(""),
    },
    Definition {
        group: "notifications",
        key: "whatsapp_provider",
        label: "Penyedia WhatsApp",
        description: "Fonnte memakai nomor WhatsApp biasa (tidak resmi). Meta Cloud API resmi; pesan bebas hanya sampai 24 jam setelah pengguna terakhir membalas.",
        kind: Kind::Select(WHATSAPP_PROVIDERS),
        default: DefaultValue::Text("off"),
    },
    Definition {
        group: "notifications",
        key: "whatsapp_token",
        label: "Token WhatsApp",
        description: "Token perangkat Fonnte, atau access token Meta. Disimpan di server dan tidak ditampilkan lagi.",
        kind: Kind::Secret { max_len: 500 },
        default: DefaultValue::Text(""),
    },
    Definition {
        group: "notifications",
        key: "whatsapp_phone_number_id",
        label: "Phone number ID (Meta)",
        description: "Hanya untuk Meta Cloud API: ID nomor pengirim dari WhatsApp Manager.",
        kind: Kind::Text { max_len: 50, required: false },
        default: DefaultValue::Text(""),
    },
];

fn definition(id: &str) -> Option<&'static Definition> {
    CATALOG.iter().find(|d| d.id() == id)
}

/// Every setting's current value (stored or default), keyed by `group.key`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Values(BTreeMap<String, Value>);

/// A WhatsApp gateway (`fonnte` or `meta`).
#[derive(Debug, Clone)]
pub struct WhatsApp {
    pub provider: String,
    pub token: String,
    /// Meta only.
    pub phone_number_id: String,
}

/// Connection to an S3-compatible bucket.
#[derive(Debug, Clone)]
pub struct S3Settings {
    /// Empty for AWS itself.
    pub endpoint: String,
    pub region: String,
    pub bucket: String,
    pub access_key: String,
    pub secret_key: String,
}

impl Values {
    fn from_rows(rows: &[Model]) -> Self {
        let stored: BTreeMap<String, &Value> = rows
            .iter()
            .map(|r| (format!("{}.{}", r.group, r.key), &r.value))
            .collect();
        Self(
            CATALOG
                .iter()
                .map(|d| {
                    let id = d.id();
                    // A stored value that no longer fits (catalog changed) falls back to the default.
                    let value = stored
                        .get(&id)
                        .filter(|v| d.check(v).is_ok())
                        .map_or_else(|| d.default.to_json(), |v| (*v).clone());
                    (id, value)
                })
                .collect(),
        )
    }

    /// The value of `group.key` (always present for catalog ids).
    #[must_use]
    pub fn get(&self, id: &str) -> Value {
        self.0.get(id).cloned().unwrap_or(Value::Null)
    }

    fn text(&self, id: &str) -> String {
        self.get(id).as_str().unwrap_or_default().to_string()
    }

    fn number(&self, id: &str) -> i64 {
        self.get(id).as_i64().unwrap_or_default()
    }

    #[must_use]
    pub fn app_name(&self) -> String {
        self.text("general.app_name")
    }

    /// Public link of a Media image setting, if one is chosen.
    #[must_use]
    pub fn media_url(&self, id: &str) -> Option<String> {
        Some(self.text(id))
            .filter(|pid| !pid.is_empty())
            .map(|pid| format!("/files/{pid}"))
    }

    /// The style preset key.
    #[must_use]
    pub fn style(&self) -> String {
        self.text("display.style")
    }

    /// The colour theme preset key.
    #[must_use]
    pub fn theme(&self) -> String {
        self.text("display.theme")
    }

    /// `#rrggbb`, or `None` for the theme default.
    #[must_use]
    pub fn primary_color(&self) -> Option<String> {
        Some(self.text("display.primary_color")).filter(|c| !c.is_empty())
    }

    #[must_use]
    pub fn session_days(&self) -> i64 {
        self.number("security.session_days")
    }

    #[must_use]
    pub fn impersonation_minutes(&self) -> u64 {
        u64::try_from(self.number("security.impersonation_minutes")).unwrap_or(30)
    }

    #[must_use]
    pub fn max_login_attempts(&self) -> u32 {
        u32::try_from(self.number("security.max_login_attempts")).unwrap_or(5)
    }

    #[must_use]
    pub fn lockout_minutes(&self) -> u64 {
        u64::try_from(self.number("security.lockout_minutes")).unwrap_or(15)
    }

    /// SMTP transport from the Email settings; `None` when no host is set, meaning the
    /// `mailer:` block of config/*.yaml is used.
    #[must_use]
    pub fn smtp(&self) -> Option<loco_rs::config::SmtpMailer> {
        let host = self.text("email.smtp_host");
        if host.trim().is_empty() {
            return None;
        }
        let user = self.text("email.smtp_username");
        Some(loco_rs::config::SmtpMailer {
            enable: true,
            host,
            port: u16::try_from(self.number("email.smtp_port")).unwrap_or(587),
            secure: false,
            tls: Some(match self.text("email.smtp_security").as_str() {
                "tls" => loco_rs::config::MailerTls::Implicit,
                "none" => loco_rs::config::MailerTls::None,
                _ => loco_rs::config::MailerTls::Starttls,
            }),
            auth: (!user.is_empty()).then(|| loco_rs::config::MailerAuth {
                user,
                password: self.text("email.smtp_password"),
            }),
            hello_name: None,
        })
    }

    /// Where new uploads go: `s3` or `local` (the server disk).
    #[must_use]
    pub fn storage_driver(&self) -> &'static str {
        if self.text("storage.driver") == "s3" {
            "s3"
        } else {
            "local"
        }
    }

    /// The stored S3 connection, whichever storage is active: files already in the
    /// bucket are still read and deleted through it after switching back to `local`.
    #[must_use]
    pub fn s3(&self) -> S3Settings {
        S3Settings {
            endpoint: self.text("storage.s3_endpoint"),
            region: self.text("storage.s3_region"),
            bucket: self.text("storage.s3_bucket"),
            access_key: self.text("storage.s3_access_key"),
            secret_key: self.text("storage.s3_secret_key"),
        }
    }

    /// Notifications also go out by email.
    #[must_use]
    pub fn notify_by_email(&self) -> bool {
        self.get("notifications.email_enabled")
            .as_bool()
            .unwrap_or(true)
    }

    /// Telegram bot token, when Telegram is on.
    #[must_use]
    pub fn telegram_token(&self) -> Option<String> {
        Some(self.text("notifications.telegram_bot_token")).filter(|t| !t.is_empty())
    }

    /// WhatsApp gateway, when one is chosen and has a token.
    #[must_use]
    pub fn whatsapp(&self) -> Option<WhatsApp> {
        let token = self.text("notifications.whatsapp_token");
        let provider = self.text("notifications.whatsapp_provider");
        (provider != "off" && !token.is_empty()).then(|| WhatsApp {
            provider,
            token,
            phone_number_id: self.text("notifications.whatsapp_phone_number_id"),
        })
    }

    /// Largest accepted upload, in bytes.
    #[must_use]
    pub fn max_upload_bytes(&self) -> usize {
        usize::try_from(self.number("storage.max_upload_mb")).unwrap_or(10) * 1024 * 1024
    }

    /// `From` header, e.g. `Toko Maju <noreply@toko.id>`; `None` keeps the mailer default.
    #[must_use]
    pub fn mail_from(&self) -> Option<String> {
        let address = self.text("email.from_address");
        if address.is_empty() {
            return None;
        }
        let name = Some(self.text("email.from_name"))
            .filter(|n| !n.is_empty())
            .unwrap_or_else(|| self.app_name());
        Some(format!("{name} <{address}>"))
    }

    #[must_use]
    pub fn timezone(&self) -> String {
        self.text("display.timezone")
    }

    #[must_use]
    pub fn date_format(&self) -> String {
        self.text("display.date_format")
    }

    /// Whether a user with these traits must have 2FA on.
    #[must_use]
    pub fn requires_2fa(&self, is_super_admin: bool) -> bool {
        match self.text("security.require_2fa").as_str() {
            "all" => true,
            "super_admin" => is_super_admin,
            _ => false,
        }
    }
}

/// A checked change: the catalog entry and its new value.
pub type Change = (&'static Definition, Value);

/// Validate `group.key → value` pairs against the catalog.
///
/// Media settings must point at an existing image.
///
/// # Errors
/// A message for the admin naming the setting.
pub async fn verify_media(db: &DatabaseConnection, changes: &[Change]) -> Result<(), String> {
    for (def, value) in changes {
        let Some(pid) = value.as_str().filter(|s| !s.is_empty()) else {
            continue;
        };
        if !matches!(def.kind, Kind::Media) {
            continue;
        }
        let ok = super::medias::Model::find_by_pid(db, pid)
            .await
            .is_ok_and(|m| m.is_image());
        if !ok {
            return Err(format!("{}: gambar tidak ditemukan di Media.", def.label));
        }
    }
    Ok(())
}

/// A new S3 bucket or endpoint would cut off the files still kept in the current one.
///
/// # Errors
/// A message for the admin saying how many files are in the way.
pub async fn verify_storage(
    db: &DatabaseConnection,
    current: &Values,
    changes: &[Change],
) -> Result<(), String> {
    let moves_bucket = changes.iter().any(|(def, value)| {
        let id = def.id();
        matches!(id.as_str(), "storage.s3_bucket" | "storage.s3_endpoint")
            && *value != current.get(&id)
    });
    if !moves_bucket {
        return Ok(());
    }
    let (_, in_s3) = super::medias::Model::count_by_driver(db)
        .await
        .map_err(|e| e.to_string())?;
    if in_s3 > 0 {
        return Err(format!(
            "Masih ada {in_s3} file Media di bucket S3 sekarang. Ubah lokasi penyimpanan ke Server dan pindahkan file-nya dulu, baru ganti bucket atau endpoint."
        ));
    }
    Ok(())
}

/// # Errors
/// The first problem, worded for the admin.
pub fn check_changes(changes: &BTreeMap<String, Value>) -> Result<Vec<Change>, String> {
    changes
        .iter()
        .map(|(id, value)| {
            let def = definition(id).ok_or_else(|| format!("Pengaturan `{id}` tidak dikenal."))?;
            def.check(value)?;
            let value = match (def.kind, value) {
                (Kind::Text { .. }, Value::String(s)) => json!(s.trim()),
                _ => value.clone(),
            };
            Ok((def, value))
        })
        // An empty secret means "keep the stored one".
        .filter(|change| {
            !matches!(change, Ok((def, Value::String(s))) if matches!(def.kind, Kind::Secret { .. }) && s.is_empty())
        })
        .collect()
}

#[async_trait::async_trait]
impl ActiveModelBehavior for ActiveModel {
    async fn before_save<C>(self, _db: &C, insert: bool) -> std::result::Result<Self, DbErr>
    where
        C: ConnectionTrait,
    {
        if !insert && self.updated_at.is_unchanged() {
            let mut this = self;
            this.updated_at = ActiveValue::Set(chrono::Utc::now().into());
            Ok(this)
        } else {
            Ok(self)
        }
    }
}

impl Model {
    /// Current values, from the cache or the database.
    ///
    /// # Errors
    /// DB or cache error.
    pub async fn current(ctx: &AppContext) -> ModelResult<Values> {
        let values = ctx
            .cache
            .get_or_insert_with_expiry(CACHE_KEY, CACHE_TTL, async {
                let rows = Entity::find().all(&ctx.db).await?;
                Ok::<_, loco_rs::Error>(Values::from_rows(&rows))
            })
            .await
            .map_err(|e| ModelError::Any(e.into()))?;
        Ok(values)
    }

    /// Store checked changes (see [`check_changes`]) and drop the cached values.
    ///
    /// # Errors
    /// DB or cache error.
    pub async fn apply(ctx: &AppContext, changes: Vec<Change>) -> ModelResult<Values> {
        let txn = ctx.db.begin().await?;
        for (def, value) in changes {
            let existing = Entity::find()
                .filter(app_settings::Column::Group.eq(def.group))
                .filter(app_settings::Column::Key.eq(def.key))
                .one(&txn)
                .await?;
            match existing {
                Some(row) => {
                    let mut row = row.into_active_model();
                    row.value = ActiveValue::set(value);
                    row.update(&txn).await?;
                }
                None => {
                    ActiveModel {
                        group: ActiveValue::set(def.group.to_string()),
                        key: ActiveValue::set(def.key.to_string()),
                        value: ActiveValue::set(value),
                        ..Default::default()
                    }
                    .insert(&txn)
                    .await?;
                }
            }
        }
        txn.commit().await?;
        ctx.cache
            .remove(CACHE_KEY)
            .await
            .map_err(|e| ModelError::Any(e.into()))?;
        Self::current(ctx).await
    }
}
