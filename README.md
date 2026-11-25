# Rust Starter Monorepo

Starter kit full-stack berbasis [Loco](https://loco.rs) ("Rails for Rust") dengan frontend React + Vite dalam satu repo. Struktur dan konvensinya mengikuti standar Loco — lihat [Prinsip](#prinsip).

| Bagian | Teknologi |
|---|---|
| Backend | Loco (di atas Axum), SeaORM; auth JWT + refresh token (cookie httpOnly), 2FA TOTP, RBAC |
| Frontend | Admin panel: React 19, Vite, TanStack Router + Query, Tailwind, shadcn/ui |
| Database | SQLite (development/test), PostgreSQL (Docker/production) |
| Background job | Worker async in-process (tanpa Redis) |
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
│   ├── components.json     # Konfigurasi shadcn (`pnpm dlx shadcn@latest add <komponen>`)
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
├── compose.yaml            # app + PostgreSQL (+ volume storage/ untuk avatar)
└── .env.example            # Template variabel env untuk Docker Compose
```

## Development Lokal

Prasyarat: Rust, Node.js, pnpm.

```sh
# 1. Build frontend (backend menyajikan frontend/dist)
cd frontend && pnpm install && pnpm build && cd ..

# 2. Jalankan backend -> http://localhost:5150
cargo loco start
```

Untuk hot reload frontend, jalankan `pnpm dev` di folder `frontend/` (http://localhost:5173). Request `/api` otomatis di-proxy ke backend.

Buat admin pertama (registrasi publik sengaja tidak ada — user dibuat admin dari halaman Pengguna):

```sh
cargo loco task user:create email:admin@example.com name:Admin password:<password> role:super_admin
```

Development lokal **tidak butuh `.env`**; default ada di `config/development.yaml` (SQLite, port 5150). Untuk override pribadi, buat `config/development.local.yaml` (otomatis di-merge dan di-ignore git).

## Docker / Production

```sh
cp .env.example .env    # lalu isi password DB, JWT_SECRET, SMTP, HOST
docker compose up -d --build
docker compose exec app /usr/app/starter-cli task user:create email:... name:... password:... role:super_admin
```

`.env` hanya dibaca oleh Docker Compose dan diteruskan sebagai environment variable ke container; `config/production.yaml` mengambilnya lewat `get_env(...)`. Aplikasi sendiri tidak membaca `.env`.

Migrasi database berjalan otomatis saat app start (`DB_AUTO_MIGRATE`, default `true`).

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
| `pnpm typecheck` (di `frontend/`) | Cek tipe frontend |

## Auth & Akses

- **Login** → access token JWT (15 menit, di memori) + refresh token di cookie httpOnly `/api/auth` (30 hari, sekali pakai, dirotasi). Reload halaman memulihkan sesi lewat `POST /api/auth/refresh-token`.
- **Sesi** tercatat di tabel `sessions`; mencabut sesi, ganti password, atau menonaktifkan user langsung mematikan access token-nya.
- **2FA** (TOTP + 10 recovery code) diatur user sendiri di Akun → Keamanan.
- **RBAC**: permission `domain.resource.action` didaftarkan di `PERMISSIONS` (`src/models/roles.rs`), dicek di controller lewat `access::authorize`. Role `super_admin` (`*`) dan `employee` dibuat oleh migrasi.
- **Menu sidebar** didefinisikan di `MENU` (`src/views/me.rs`) dan difilter sesuai permission.
- **Impersonation** (`iam.user.impersonate`): token 30 menit tanpa refresh; super admin tidak bisa di-impersonate.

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
