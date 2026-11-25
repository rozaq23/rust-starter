# wms-admin

Antarmuka admin Warehouse Management System (WMS) Natura Nest. SPA React yang bicara
ke `apps/api` — single-tenant, tanpa multi-tenant, tanpa billing.

Dokumen ini mencakup spesifikasi aplikasi **dan** cara men-deploy seluruh stack
(`db` + `api` + `admin`), baik lewat aaPanel maupun tanpa panel sama sekali.

---

## 1. Ringkasan

| | |
|---|---|
| Framework | React 19 + Vite 8 |
| Router | TanStack Router (file-based, auto code-splitting) |
| Data | TanStack Query |
| UI | shadcn/ui + Tailwind CSS 4 + Radix |
| Form | TanStack Form + React Hook Form + Zod |
| Auth | Better Auth (client) — sesi berbasis cookie |
| Bahasa | TypeScript 5.7 |
| Runtime dev | Bun |
| Port dev | `9755` |
| Image produksi | nginx `alpine-slim` + hasil build statis — **±18,5 MB** |

Backend-nya (`apps/api`): Bun + Hono + Drizzle ORM + PostgreSQL 17, 44 tabel,
image ±111 MB.

---

## 2. Arsitektur

Admin **tidak** memanggil API lewat domain terpisah. Nginx di dalam image admin
menyajikan file statis sekaligus mem-proxy `/api` dan `/health` ke container `api`:

```
browser
  │  https://wms.contoh.id
  ▼
nginx aaPanel / Caddy / nginx host   ← TLS, domain, HTTP/2
  │  http://127.0.0.1:9755
  ▼
nginx container admin                ← static + SPA fallback + proxy
  ├── /            → /usr/share/nginx/html (index.html)
  ├── /api/*       → http://api:3100
  └── /health      → http://api:3100
                        │
                        ▼
                   container api (Bun/Hono)
                        │
                        ▼
                   container db (Postgres 17)
```

Konsekuensi penting: **semua request berasal dari satu origin**. Cookie sesi Better
Auth otomatis same-origin, jadi tidak perlu `SameSite=None`, tidak perlu konfigurasi
CORS lintas domain. Hanya `admin` yang membuka port ke host; `api` dan `db` tetap di
jaringan internal Docker dan tidak pernah terekspos.

---

## 3. Struktur folder

Konvensi: **satu folder per halaman**, komponen khusus halaman diletakkan bersebelahan.

```
src/
  routes/
    _app/
      <halaman>/
        index.tsx           ← komponen route
        -components/        ← komponen lokal (prefix `-` = diabaikan router)
    index.tsx               ← halaman login
  components/               ← komponen lintas halaman (shadcn/ui, layout, shell)
  lib/
    api.ts                  ← wrapper fetch; base URL + kredensial cookie
    auth-client.ts          ← klien Better Auth
  env.ts                    ← validasi env klien (Zod)
nginx.conf                  ← konfigurasi nginx untuk image produksi
```

`routeTree.gen.ts` di-generate oleh plugin TanStack Router saat `vite build` /
`vite dev` berjalan — **jangan diedit tangan**, dan tidak perlu CLI terpisah.

---

## 4. Halaman & hak akses

Empat peran, disemai oleh `bun run db:seed` di `apps/api`:

| Peran | Cakupan |
|---|---|
| `admin` | Akses penuh, termasuk manajemen pengguna & audit log |
| `warehouse_manager` | Operasional gudang: pembelian, stok, QC, laporan |
| `operator` | Eksekusi harian: scan kirim/return, order, opname |
| `viewer` | Hanya membaca: produk, inventori, laporan |

Sumber kebenaran matriks ini adalah `PAGE_ACCESS` di
`apps/api/src/auth/permissions.ts` — **server yang menegakkan, bukan UI**. Menyembunyikan
menu di frontend hanyalah kenyamanan; endpoint tetap menolak dengan `403`.

| Halaman | Peran |
|---|---|
| `/dashboard` | semua |
| `/products`, `/inventory`, `/scan-logs`, `/roas` | semua |
| `/mutasi-stok`, `/mutasi-opname`, `/mutasi-return` | admin, warehouse_manager, viewer |
| `/laporan-scan`, `/laporan-resi`, `/laporan-return` | admin, warehouse_manager, viewer |
| `/suppliers`, `/purchasing`, `/purchase-orders`, `/stores` | admin, warehouse_manager |
| `/qc`, `/analytics`, `/monitoring-orders`, `/return-monitoring`, `/activity-log` | admin, warehouse_manager |
| `/scan` (+ `kirim`, `return`, `multi-kirim`, `multi-return`) | admin, warehouse_manager, operator |
| `/orders` (+ `new`, `:orderId`), `/returns`, `/opname` | admin, warehouse_manager, operator |
| `/user-management`, `/audit-log` | admin |

Akun super-admin (env `SUPER_ADMIN_EMAIL` di API) dilindungi: tidak bisa dinonaktifkan
atau dihapus, bahkan oleh admin lain.

---

## 5. Permukaan API

Semua di bawah origin yang sama:

| Prefix | Keterangan |
|---|---|
| `/health` | Status API + koneksi DB (dipakai healthcheck container) |
| `/api/auth/*` | Better Auth (sign-in, sesi) |
| `/api/entities/*` | CRUD generik per entitas |
| `/api/functions/*` | Fungsi domain (purchasing, QC, returns, monitoring, laporan, maintenance) |
| `/api/orders`, `/api/customers` | Order NON_MP + pelanggan |
| `/api/kiriminaja/*`, `/api/biteship/*`, `/api/shipping/*` | Ekspedisi & cek ongkir |
| `/api/webhooks/kiriminaja` | Publik; diverifikasi Bearer token sendiri |
| `/api/admin/*` | Manajemen pengguna, backup |
| `/api/labels/*` | PDF label pengiriman |

Kontrak API memakai **snake_case** dan angka sebagai `number`. Nama field diturunkan
langsung dari nama kolom Drizzle (`apps/api/src/db/mapping.ts`) — mengganti nama kolom
otomatis mengganti nama field API.

---

## 6. Pengembangan lokal

Prasyarat: **Bun ≥ 1.3**, **PostgreSQL 17**.

```bash
bun install                      # dari root repo
cp .env.docker.example .env      # lalu isi DB_PASSWORD, BETTER_AUTH_SECRET, dst.

cd apps/api
bun run db:migrate               # terapkan drizzle/0000_init.sql ke DB kosong
bun run db:seed                  # peran + user admin + prefix kurir
bun run dev                      # API di :3100

cd ../admin
bun run dev                      # admin di :9755
```

Di mode dev, Vite mem-proxy `^/(api|health)` ke `http://localhost:3100` dan menulis
ulang header `origin`, sehingga cookie Better Auth tetap valid. Karena itu
`VITE_SERVER_URL` **tidak dipakai saat dev** — `import.meta.env.DEV` membuat base URL
menjadi string kosong (relatif).

Skrip lain:

```bash
bun run build       # tsc -b && vite build  → dist/
bun run lint
bun run test:e2e    # Playwright
```

Di `apps/api`: `bun test` (76 test), `bun run typecheck`, `bun run db:studio`.

---

## 7. Variabel lingkungan

### Build-time (di-inline ke bundle, tidak bisa diubah saat runtime)

| Variabel | Wajib | Keterangan |
|---|---|---|
| `VITE_SERVER_URL` | ya | Origin publik admin, mis. `https://wms.contoh.id`. Karena nginx mem-proxy `/api`, nilainya adalah **URL situs itu sendiri**, bukan URL API terpisah. |
| `VITE_DEVELOPER_EMAIL` | tidak | Kalau diisi, harus email valid. Kosongkan saja bila tak dipakai. |

`VITE_SERVER_URL` dipanggang ke dalam JavaScript saat `vite build`. Mengubahnya berarti
**build ulang image**, bukan restart container. Build akan **gagal keras** bila nilainya
kosong — ini disengaja: tanpa penjagaan itu, Vite memanggang string kosong, validasi
Zod di `src/env.ts` gagal diam-diam, dan admin jatuh ke `http://localhost:3100` di
browser pengguna. Image "berhasil" dibangun tapi rusak saat dibuka.

### Runtime (dibaca container `api`)

| Variabel | Wajib | Keterangan |
|---|---|---|
| `GHCR_OWNER` | ya | Owner GitHub, huruf kecil semua |
| `IMAGE_TAG` | — | Default `latest` |
| `PUBLIC_URL` | ya | Harus **sama persis** dengan `VITE_SERVER_URL` |
| `DB_USER`, `DB_PASSWORD`, `API_DB_NAME` | ya | Kredensial Postgres di dalam compose |
| `BETTER_AUTH_SECRET` | ya | ≥ 32 karakter acak: `openssl rand -base64 32` |
| `SUPER_ADMIN_EMAIL` | ya | Akun yang dilindungi |
| `ADMIN_BIND`, `ADMIN_HOST_PORT` | — | Default `127.0.0.1:9755` |
| `TELEGRAM_*`, `R2_*`, `OPENROUTER_*`, `KIRIMINAJA_*` | tidak | Integrasi opsional |
| `BACKUP_KEEP` | — | Jumlah backup harian yang disimpan (default 7) |

`PUBLIC_URL` dipakai untuk `BETTER_AUTH_URL`, `ADMIN_BASE_URL`, dan `CORS_ORIGIN`
sekaligus. Kalau ia berbeda dari `VITE_SERVER_URL`, Better Auth akan menolak request
karena pemeriksaan origin — dan gejalanya adalah login yang gagal tanpa pesan jelas.

Templat lengkap: `.env.docker.example` di root repo.

---

## 8. Build image

Root `Dockerfile` punya dua target:

```bash
# dari root repo
docker build --target admin -t wms-admin --build-arg VITE_SERVER_URL=https://wms.contoh.id .
docker build --target api   -t wms-api .
```

Kenapa image-nya kecil:

- `node_modules` hanya hidup di stage builder, tidak pernah ikut ke image final
- API di-bundle `bun build` jadi satu berkas `server.js` (±1,6 MB)
- admin final hanya berisi aset statis + nginx `alpine-slim`, nol toolchain
- `bun install --filter` — dependensi app lama (Prisma, three.js) tidak ikut ter-install

Image `api` sengaja memasang `postgresql17-client`: `src/services/backup.ts` memanggil
`pg_dump` untuk backup harian pukul 03:00. Versi mayornya harus cocok dengan server
Postgres 17.

### CI

`.github/workflows/build-images.yml` membangun kedua image pada setiap push ke `main`
dan setiap tag `v*`, lalu mendorongnya ke `ghcr.io/<owner>/wms-api` dan
`ghcr.io/<owner>/wms-admin` (linux/amd64).

**Sebelum push pertama**, set GitHub *variable* `PUBLIC_URL` di
Settings → Secrets and variables → Actions → Variables. Bila kosong, build admin gagal
dengan pesan eksplisit.

Opsional: secret `DEPLOY_WEBHOOK_URL` (+ `DEPLOY_WEBHOOK_TOKEN`) untuk memicu deploy di
VPS setelah image terdorong. Bila secret kosong, job deploy dilewati.

**Kuota GHCR:** paket publik gratis tanpa batas; paket privat masuk kuota GitHub
Packages (paket Free: 500 MB penyimpanan, 1 GB transfer/bulan). Yang biasanya menghabiskan
kuota bukan ukuran image, melainkan **versi untagged yang menumpuk** — setiap push
menghasilkan tag `sha-xxxxxxx` baru. Pertimbangkan job pembersih retensi.

---

## 9. Deploy ke VPS

### 9.0 Persiapan (berlaku untuk kedua cara)

```bash
# di VPS
git clone https://github.com/<owner>/wms.git /srv/wms
cd /srv/wms
cp .env.docker.example .env
nano .env                        # isi GHCR_OWNER, PUBLIC_URL, DB_PASSWORD, BETTER_AUTH_SECRET, ...
```

Image bersifat privat, jadi VPS harus login sekali (PAT dengan scope `read:packages`):

```bash
echo "$GHCR_PAT" | docker login ghcr.io -u <username-github> --password-stdin
docker compose pull
docker compose up -d
```

Cek:

```bash
docker compose ps                       # ketiganya harus (healthy)
curl -s localhost:9755/health           # {"status":"ok","db":"up",...}
```

Terakhir, siapkan skema database. **Sekali saja, pada DB yang benar-benar kosong:**

```bash
docker compose exec -T db psql -U wms_user -d wms_db_new -v ON_ERROR_STOP=1 \
  < apps/api/drizzle/0000_init.sql
```

Lalu semai peran, akun admin, dan prefix kurir. Ini butuh Bun — dan image `api` sengaja
hanya berisi `server.js`, tanpa toolchain maupun kode sumber. Jalankan lewat container
sekali pakai yang menempel ke jaringan compose:

```bash
docker run --rm --network wms_default -v "$PWD":/repo -w /repo \
  -e API_DATABASE_URL="postgresql://wms_user:$DB_PASSWORD@db:5432/wms_db_new" \
  oven/bun:1.3.14-alpine \
  sh -c "bun install --frozen-lockfile --filter wms-api && cd apps/api && bun run db:seed"
```

(`wms_default` = jaringan default compose, karena `name: wms` di `docker-compose.yml`.
Perintah ini mengunduh dependensi API, jadi butuh beberapa menit pada eksekusi pertama.)

Migrasi susulan di `apps/api/migrations/*.sql` diterapkan dengan cara yang sama seperti
skema awal:

```bash
docker compose exec -T db psql -U wms_user -d wms_db_new -v ON_ERROR_STOP=1 \
  < apps/api/migrations/0006_orders_provider_order_id.sql
```

> Compose **tidak** menjalankan migrasi otomatis saat start. Ini disengaja: entrypoint
> yang diam-diam mengubah skema produksi adalah cara termudah kehilangan data.

### 9.1 Tanpa aaPanel (nginx / Caddy di host)

`admin` sudah mendengarkan di `127.0.0.1:9755`. Tinggal terminasi TLS di depannya.

Caddy — dua baris, sertifikat otomatis:

```caddy
wms.contoh.id {
    reverse_proxy 127.0.0.1:9755
}
```

Nginx host:

```nginx
server {
    listen 443 ssl http2;
    server_name wms.contoh.id;

    ssl_certificate     /etc/letsencrypt/live/wms.contoh.id/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/wms.contoh.id/privkey.pem;

    client_max_body_size 25m;

    location / {
        proxy_pass http://127.0.0.1:9755;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Tidak perlu blok `location /api` terpisah — nginx di dalam container yang mengurusnya.

### 9.2 Dengan aaPanel

aaPanel memakai nginx-nya sendiri sebagai *edge*: domain, TLS, firewall. Container tetap
membawa nginx-nya sendiri sebagai *app server* (file statis, SPA fallback, proxy `/api`).
Keduanya tidak bertabrakan, dan itulah yang membuat image tetap bisa dipindah ke VPS
mana pun tanpa menyentuh konfigurasi panel.

1. **Website → Add site.** Isi domain (`wms.contoh.id`). Pilih PHP: **Pure static /
   tidak ada**. Jangan buat database di sini — Postgres sudah di dalam compose.
2. **SSL.** Buka situs → SSL → Let's Encrypt → terbitkan → aktifkan **Force HTTPS**.
3. **Reverse proxy.** Buka situs → Reverse proxy → Add:
   - Proxy name: `wms`
   - Target URL: `http://127.0.0.1:9755`
   - Send domain: `$host`
   - Enable cache: **off** (aset sudah ber-hash dan di-cache oleh nginx container;
     cache ganda hanya membuat deploy baru tidak kelihatan)
4. **Ukuran upload.** Situs → Config → tambahkan `client_max_body_size 25m;` agar
   unggah PDF label tidak tertolak `413`.
5. **Firewall.** Buka `80`/`443` saja. **Jangan** buka `9755` ke publik — biarkan
   `ADMIN_BIND=127.0.0.1` supaya container hanya dapat dijangkau dari dalam VPS.

Jangan aktifkan Docker manager aaPanel untuk mengelola stack ini; gunakan
`docker compose` dari `/srv/wms` agar `.env` dan file compose tetap satu sumber.

### 9.3 Deploy ulang

```bash
cd /srv/wms
docker compose pull
docker compose up -d --remove-orphans
docker image prune -f
```

Bila memakai webhook GitHub Actions, arahkan ke skrip yang menjalankan perintah di atas.
Catatan: `scripts/` **tidak ikut ter-commit** (ada di `.gitignore`), jadi VPS perlu
salinan skrip deploy-nya sendiri.

Rollback = ganti `IMAGE_TAG` di `.env` ke tag `sha-xxxxxxx` sebelumnya, lalu
`docker compose up -d`.

---

## 10. Cadangan data

Volume `api_data` menyimpan backup `pg_dump` harian (`/data/backups`) dan PDF label
(`/data/labels`). Volume `pgdata` menyimpan database itu sendiri. Keduanya **harus**
ikut dicadangkan ke luar VPS — backup yang tinggal di mesin yang sama bukan backup.

```bash
docker compose exec db pg_dump -U wms_user --no-owner wms_db_new | gzip > wms-$(date +%F).sql.gz
```

---

## 11. Pemecahan masalah

| Gejala | Sebab | Perbaikan |
|---|---|---|
| Halaman tampil, tapi setiap request API `pending` lalu timeout | Nginx container tidak bisa me-resolve nama `api`. `resolver 127.0.0.11` khusus DNS embedded **Docker** — Podman memakai alamat lain (mis. `10.89.1.1`) | Jalankan dengan Docker, atau sesuaikan `resolver` di `nginx.conf` |
| Login gagal tanpa pesan; sesi tidak tersimpan | `PUBLIC_URL` ≠ `VITE_SERVER_URL`, sehingga Better Auth menolak origin | Samakan keduanya, lalu **build ulang** image admin |
| Admin di produksi menembak `localhost:3100` | Image dibangun dengan `VITE_SERVER_URL` kosong | Set GitHub variable `PUBLIC_URL`, jalankan ulang workflow |
| Refresh di `/dashboard` → 404 | SPA fallback tidak aktif | Pastikan `nginx.conf` bawaan image dipakai (`try_files $uri $uri/ /index.html`) |
| Endpoint mengembalikan `403` walau sudah login | Pengguna tidak punya peran yang dibutuhkan; peran belum di-seed | `bun run db:seed`, lalu periksa `user_roles` |
| Deploy baru tidak kelihatan di browser | `index.html` ter-cache di edge | Matikan cache di reverse proxy; `index.html` sudah `Cache-Control: no-store` dari container |
| `413 Request Entity Too Large` saat unggah label | Batas body di reverse proxy host | `client_max_body_size 25m;` |

---

## 12. Catatan operasional

- Stack lama (Express + Prisma + Vite) ada di `legacy/`, mandiri dan **tidak** dipakai
  image ini.
- Tidak ada migrasi otomatis di entrypoint. Terapkan `apps/api/migrations/*.sql` secara
  sadar, satu per satu.
- `db` tidak mempublikasikan port ke host. Akses lewat `docker compose exec db psql`.
- Backup harian dijadwalkan in-process oleh scheduler API (croner), bukan cron sistem.
