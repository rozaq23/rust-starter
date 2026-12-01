# Rust Starter Monorepo

Starter kit full-stack berbasis [Loco](https://loco.rs) ("Rails for Rust") dengan frontend React + Vite dalam satu repo. Struktur dan konvensinya mengikuti standar Loco — lihat [Prinsip](#prinsip).

| Bagian | Teknologi |
|---|---|
| Backend | Loco (di atas Axum), SeaORM; auth JWT + refresh token (cookie httpOnly), 2FA TOTP, RBAC |
| Frontend | Admin panel: React 19, Vite, TanStack Router + Query, Tailwind, shadcn/ui |
| Database | SQLite (development/test), PostgreSQL (production) |
| Job & cache | Development: in-process + memori. Production: Redis (antrean job + cache) |
| Deploy | Dockerfile multi-stage + Docker Compose |

## Struktur Folder

```
.
├── src/                    # Backend (Rust)
│   ├── app.rs              # Pusat aplikasi: daftar routes, workers, tasks, seeds
│   ├── bin/main.rs         # Entry point CLI (`cargo loco ...`)
│   ├── controllers/        # Handler HTTP + route: auth, me, users, roles, permissions
│   │   └── access.rs       # Cek akses bersama: user dari JWT, sesi masih hidup, permission
│   ├── models/             # Logika domain ("fat model"): users, roles (+ katalog permission), sessions
│   │   └── _entities/      # DIGENERATE dari skema DB — jangan diedit manual
│   ├── views/              # Bentuk response JSON (entity tidak dikirim langsung)
│   ├── dtos/               # DTO umum (pagination, error)
│   ├── workers/            # Background job
│   ├── tasks/              # Perintah CLI (`cargo loco task <nama>`)
│   ├── mailers/            # Email (kosong; `cargo loco generate mailer <nama>`)
│   ├── initializers/       # Wiring saat startup
│   ├── data/settings.rs    # Tipe untuk blok `settings:` di config
│   └── fixtures/           # Data seed (users.yaml)
├── migration/              # Migrasi database (crate terpisah di workspace)
├── config/                 # Satu-satunya sumber konfigurasi, per environment (LOCO_ENV)
│   ├── development.yaml
│   ├── test.yaml
│   └── production.yaml     # Secret via get_env(...) tanpa default: gagal boot jika belum di-set
├── frontend/               # Admin panel (SPA, disajikan Loco dari frontend/dist)
│   ├── components.json     # Konfigurasi shadcn (`bunx shadcn@latest add <komponen>`)
│   └── src/
│       ├── routes/         # Halaman (TanStack Router, berbasis file)
│       │   ├── index.tsx   # Login (+ langkah kode 2FA)
│       │   └── _app/       # Halaman yang butuh login: dashboard, account/, core/{users,roles,permissions}
│       ├── modules/core/   # Fitur: login, dashboard, account (profil/keamanan), iam (users/roles), search
│       ├── components/     # Layout (sidebar, header), data-table, ui/ (shadcn)
│       ├── lib/            # api-client (refresh token otomatis), api-types, auth, rbac
│       ├── bindings/       # Tipe TS hasil generate dari src/views (jangan diedit)
│       └── routeTree.gen.ts # Digenerate plugin router — jangan diedit
├── tests/                  # Test: requests (API), models, tasks, workers
├── examples/playground.rs  # Tempat coba-coba kode (`cargo playground`)
├── .github/workflows/      # CI (GitHub Actions)
├── .claude/, AGENTS.md     # Panduan Loco untuk AI coding agent
├── Cargo.toml              # Cargo workspace (app + migration)
├── Dockerfile              # Build image production (frontend + backend)
├── compose.yaml            # app + PostgreSQL + Redis (+ volume storage/ untuk avatar)
└── .env.example            # Template variabel env untuk Docker Compose
```

## Development Lokal

Prasyarat: Rust 1.100 (otomatis dari `rust-toolchain.toml` via rustup), [Bun](https://bun.sh) 1.4.5+, dan [just](https://just.systems) (`winget install Casey.Just` atau `cargo install just`).

```sh
just setup    # sekali: install dependency frontend, build, buat database + data demo
just dev      # backend + Vite (hot reload) dalam satu terminal → http://localhost:5173
```

`just` tanpa argumen menampilkan semua perintah. Yang paling sering dipakai:

| Perintah | Fungsi |
|---|---|
| `just dev` | Backend + frontend dengan hot reload (Ctrl+C menghentikan keduanya) |
| `just start` | Backend saja, menyajikan frontend hasil build → http://localhost:5150 |
| `just seed` | Kembalikan database ke data demo (`src/fixtures/*.yaml`) |
| `just check` | fmt + clippy + test + type-check frontend — jalankan sebelum commit |
| `just user <email> <nama> <password> [role]` | Buat user lewat CLI |

`just` tidak membaca `.env` di root (file itu khusus Docker Compose), jadi lokal tetap memakai SQLite. Request `/api` di-proxy Vite ke backend (port 5150).

Data demo (`just seed`):

| Email | Role | Bisa |
|---|---|---|
| `superadmin@example.com` | Super Admin | Semua |
| `administrator@example.com` | Administrator | Semua fitur IAM, tanpa status super admin |
| `manager@example.com` | Pengelola Pengguna | Tambah/ubah user, atur role |
| `viewer@example.com` | Peninjau | Hanya melihat user, role, permission |
| `employee@example.com` | Employee | Tidak ada izin (hanya dashboard & akun sendiri) |
| `nonaktif@example.com` | Employee | Akun nonaktif — login ditolak |

Semua akun demo berpassword `12341234`. Di halaman login (development) ada panel **Login cepat** untuk masuk sekali klik. Seeder menolak berjalan di production.

Atau buat admin sendiri (registrasi publik sengaja tidak ada — user dibuat admin dari halaman Pengguna):

```sh
just user admin@example.com Admin <password> super_admin
```

Development lokal **tidak butuh `.env`**; default ada di `config/development.yaml` (SQLite, port 5150). Untuk override pribadi, buat `config/development.local.yaml` (otomatis di-merge dan di-ignore git).

## Docker / Production

```sh
cp .env.example .env    # lalu isi password DB, JWT_SECRET, SMTP, HOST
just up                 # = docker compose up -d --build
docker compose exec app /usr/app/starter-cli task user:create email:... name:... password:... role:super_admin
```

`.env` hanya dibaca oleh Docker Compose dan diteruskan sebagai environment variable ke container; `config/production.yaml` mengambilnya lewat `get_env(...)`. Aplikasi sendiri tidak membaca `.env`.

Migrasi database berjalan otomatis saat app start (`DB_AUTO_MIGRATE`, default `true`). Container app menjalankan web server **dan** worker (`start --server-and-worker`), mengambil job dari Redis; untuk skala besar jalankan container tambahan dengan `start --worker`.

## Perintah Umum

| Perintah | Fungsi |
|---|---|
| `cargo loco start` | Jalankan server |
| `cargo loco routes` | Lihat semua route |
| `cargo loco generate scaffold post title:string! content:text --api` | CRUD lengkap (model, migrasi, controller, test) |
| `cargo loco generate model\|controller\|migration\|worker\|task\|mailer <nama>` | Generate komponen |
| `cargo loco db migrate` / `db reset` / `db seed` | Kelola database |
| `cargo loco task <nama>` | Jalankan task |
| `cargo loco doctor` | Cek konfigurasi & koneksi |
| `cargo test` | Jalankan test (sekaligus regenerate `frontend/src/bindings`) |
| `bun run typecheck` (di `frontend/`) | Cek tipe frontend |

## Auth & Akses

- **Login** → access token JWT (15 menit, di memori) + refresh token di cookie httpOnly `/api/internal/auth` (30 hari, sekali pakai, dirotasi). Reload halaman memulihkan sesi lewat `POST /api/internal/auth/refresh-token`.
- **Sesi** tercatat di tabel `sessions`; mencabut sesi, ganti password, atau menonaktifkan user langsung mematikan access token-nya.
- **2FA** (TOTP + 10 recovery code) diatur user sendiri di Akun → Keamanan.
- **RBAC**: permission `module.group.menu.action` (mis. `core.iam.users.read`; bagian sebelum aksi = key menu di sidebar) didaftarkan di `PERMISSIONS` (`src/models/roles.rs`), dicek di controller lewat `access::authorize`. Role `super_admin` (`*`) dan `employee` dibuat oleh migrasi.
- **Menu sidebar** didefinisikan di `MENU` (`src/views/me.rs`) dan difilter sesuai permission.
- **Impersonation** (`core.iam.users.impersonate`): token 30 menit tanpa refresh; super admin tidak bisa di-impersonate.
- **Dua API**: `/api/internal/...` untuk SPA ini (boleh berubah kapan saja) dan `/api/v1/...` untuk sistem lain seperti HRIS (stabil, hanya menerima API key). Lihat bagian "API surfaces" di `AGENTS.md`.
- **API key** (Pengaturan → API keys, izin `core.settings.api_keys.manage`): hanya berlaku di `/api/v1`, dengan akses terbatas (`users.read`, `users.status`) yang tidak melebihi izin pemiliknya.

## API publik `/api/v1`

Kirim key di header `Authorization: Bearer sk_…`. Respons memakai snake_case; error berbentuk `{ "error", "description" }`.

| Endpoint | Akses | Keterangan |
|---|---|---|
| `GET /api/v1/users` | `users.read` | Daftar pengguna, urut `updated_at, id`. Filter: `updated_since` (RFC 3339), `active`, `archived`, `invite_pending`, `email`; `page`, `per_page` (default 100, maks 500). |
| `GET /api/v1/users/{id}` | `users.read` | Satu pengguna. |
| `POST /api/v1/users/{id}/deactivate` | `users.status` | Menonaktifkan dan mengakhiri semua sesinya. Idempoten. |
| `POST /api/v1/users/{id}/activate` | `users.status` | Mengaktifkan kembali. Idempoten. |

Super admin dan pemilik key tidak bisa diubah lewat API (403); pengguna yang diarsipkan dijawab 409. Untuk sinkronisasi, ambil berkala dengan `updated_since` = waktu sinkron terakhir; pengguna yang dihapus permanen tidak muncul, jadi lakukan sinkron penuh sesekali.

## Notifikasi

Menu **Notifikasi** mengatur semua pesan yang keluar dari aplikasi:

| Halaman | Isi | Izin |
|---|---|---|
| Pengirim | Bot Telegram, akun WhatsApp (Fonnte, Meta, GOWA), dan pengirim email (SMTP dari Pengaturan → Email). Yang bertanda **Pribadi** mengirim notifikasi untuk satu pengguna ke kontaknya sendiri (Profil). | `core.notifications.senders.*` |
| Alamat | Tujuan notifikasi tim: chat/grup/topik/channel Telegram, nomor/grup WhatsApp, email. Ada tombol **Uji kirim**. | `core.notifications.addresses.*` |
| Aturan | Untuk tiap kejadian tim (mis. pengguna dinonaktifkan), ke alamat mana dikirim. | `core.notifications.routes.*` |
| Riwayat | Setiap pesan yang dikirim beserta hasilnya (terkirim/gagal dan alasannya). | `core.notifications.deliveries.read` |

Modul memanggil `notifications::emit(&ctx, "<kunci kejadian>", &pesan, penerima)`; daftar kejadian ada di `EVENTS` (`src/models/notifications.rs`). Lihat bagian "Notifications" di `AGENTS.md`.

## Pengaturan Sistem

Halaman **Pengaturan Sistem** (`/core/settings`, izin per halaman `core.settings.<grup>.read`/`update`, mis. `core.settings.email.update`) menyimpan nilai di tabel `app_settings` (`group`, `key`, `value`). Daftar pengaturan — grup, tipe, default, validasi — ada di `CATALOG` (`src/models/app_settings.rs`); tabel hanya berisi nilai yang diubah admin. Dibaca lewat `app_settings::Model::current(&ctx)` (di-cache: memori saat dev, Redis di production).

| Pengaturan | Dipakai untuk |
|---|---|
| Nama aplikasi | Login, judul tab, footer, nama di aplikasi authenticator |
| Lama sesi login / impersonation | Umur refresh token dan token impersonation |
| Wajibkan 2FA | Pengguna yang tercakup hanya bisa membuka halaman Keamanan sampai 2FA aktif |
| Zona waktu / format tanggal | Semua tanggal & jam di frontend (`frontend/src/lib/clock.ts`) |

Menambah pengaturan: tambah baris di `CATALOG`, baca dengan `Values::get("grup.key")` (atau tambah accessor). Halaman admin otomatis menampilkannya.

Menambah fitur baru: endpoint di `src/controllers/` → permission di `roles.rs` → item menu di `views/me.rs` → path di `frontend/src/lib/api-types.ts` → halaman di `frontend/src/routes/_app/`.

## Prinsip

Mengikuti panduan Loco (lihat `AGENTS.md` dan `.claude/skills/loco/`):

1. **Generate, lalu edit.** Selalu pakai `cargo loco generate` — generator juga mendaftarkan module, route, dan worker-nya. Rust tidak punya autoloading, jadi wiring manual rawan terlewat.
2. **Pakai yang sudah disediakan Loco.** ORM, queue, scheduler, mailer, task, storage, cache, dan test harness sudah ada; jangan tambah crate untuk hal yang sama.
3. **Fat model, slim controller.** Logika domain di `models/`; controller hanya parse input, panggil model, render lewat `views/`.
4. **Konfigurasi hanya lewat `config/*.yaml`.** Tidak ada `std::env::var` di kode aplikasi; nilai dari environment masuk via `get_env(...)`.

Sebelum commit:

```sh
cargo fmt --all
cargo clippy --all-targets -- -D warnings
cargo test
```

Dokumentasi lengkap: https://loco.rs/docs/
