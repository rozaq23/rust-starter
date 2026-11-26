# Roadmap fitur bawaan starter

Checklist fitur "Core System". Satu fitur = satu commit, lengkap dengan migrasi, endpoint +
permission, halaman, dan test (`just check` hijau). Ikuti aturan di `AGENTS.md`.

Keputusan: tanpa multi-tenancy untuk saat ini; UI dwibahasa (Indonesia default, Inggris).

## 0. Fondasi
- [x] Pengaturan aplikasi (key/group/value) — `app_settings`
- [x] Menu bergrup "Core System" (Identity & Access, Content, System, Notifikasi, Pengaturan) + halaman Pengaturan per bagian
- [ ] i18n: bahasa UI Indonesia/Inggris (default di Pengaturan, pilihan per user)

## A. Keamanan
- [x] Rate limit + lockout login dan kode 2FA (Redis/`ctx.cache`) — per akun; per-IP menunggu `remote_ip` + trusted proxies
- [x] Security headers + CORS (middleware Loco) — CSP ketat; CORS sengaja mati (satu origin)
- [x] Soft delete user (arsip + pulihkan + hapus permanen dua langkah)
- [x] Pengaturan SMTP → lupa password + undangan user via email

## C. Fitur inti
- [x] Audit log (siapa, apa, kapan; pencarian + filter) — belum: filter rentang tanggal, retensi otomatis
- [x] Media manager + pengaturan Penyimpanan (lokal / S3-compatible) — avatar masih di disk server
- [x] Identitas & Tampilan (logo, favicon, warna)
- [x] Notifikasi multi-channel: in-app (lonceng), email, Telegram, WhatsApp (Fonnte / Meta Cloud API) — worker sendiri, bukan `loco_rs::notifications` (kanalnya hanya Slack/webhook/email YAML); belum: preferensi kanal per user, push real-time
- [ ] Pengumuman (banner per role, terjadwal)
- [ ] API keys (izin + kedaluwarsa)
- [ ] Webhook (event → URL, HMAC, retry)
- [ ] Backup database (manual + terjadwal)
- [ ] Pemantau sistem (DB, Redis, antrean job, scheduler, versi)
- [ ] Mode maintenance
- [ ] Preferensi user (bahasa, zona waktu, channel notifikasi)
- [ ] Import/export CSV/Excel (mulai dari Users)
- [ ] Login Google/Microsoft (`auth_oauth` Loco)
- [ ] Dashboard berisi data (widget dari audit log & statistik)
- [ ] Dokumentasi API OpenAPI/Swagger + tipe frontend tergenerate

## D. Tambahan
- [ ] Feature flags
- [ ] Bersihkan cache (tombol admin)
- [ ] Passkey (WebAuthn)
- [ ] IP allowlist untuk admin
- [ ] Kepatuhan UU PDP: ekspor/hapus data pribadi per user, retensi audit log
- [ ] Test frontend (`bun test`) + e2e (Playwright) di CI
