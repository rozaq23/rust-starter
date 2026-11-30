# Notification Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One engine every module calls to send a notification: personal ones to the user,
team ones routed by the admin to Telegram / WhatsApp / email addresses, every send logged.

**Architecture:** Four tables (senders, addresses, routes, deliveries). `notifications::emit`
writes one delivery row per destination and queues `outbound_message` with the delivery pid;
the worker sends through the sender's provider and marks the row. Admin API under
`/api/internal/notify/`, four SPA pages in a new sidebar group "Notifikasi".

**Tech Stack:** Loco 1.3.1 (SeaORM 2, background workers), reqwest 0.13, React + TanStack
(Form, Table, Router, Query) + shadcn/ui, bun.

**Spec:** `docs/superpowers/specs/2026-11-30-notification-engine-design.md`

## Global Constraints

- Tokens and passwords never go back to the browser and never appear in an error or log
  (`reqwest::Error::without_url()` for Telegram, whose URL holds the token).
- Emitting never fails the caller because of a gateway: sending is always queued.
- WhatsApp team addresses: **Fonnte or GOWA only**; Meta senders are personal-only.
- Event keys: four parts `module.group.menu.event`, lowercase with `_`; personal or team, never both.
- Permission keys (exact): `core.notifications.senders.read`/`.update`,
  `core.notifications.addresses.read`/`.update`, `core.notifications.routes.read`/`.update`,
  `core.notifications.deliveries.read`. `core.settings.notifications.*` disappears.
- UI copy in Indonesian; API errors `{ error, description }`. AGENTS.md rules apply in full
  (shadcn only, `useAppForm`, `DataTable`/`ServerDataTable`, `SelectionBar`, theme tokens,
  integer PK + `pid` in the API, queries that behave the same on SQLite and Postgres).
- **The working tree holds other sessions' uncommitted work** (webhooks: never commit or
  edit; media/announcements: not ours). Files we share with it: `migration/src/lib.rs`,
  `src/app.rs`, `src/models/mod.rs`, `src/models/_entities/{mod,prelude}.rs`,
  `src/models/app_settings.rs`, `src/controllers/settings.rs`,
  `frontend/src/modules/core/settings/settings-page.tsx`, `frontend/src/lib/api-types.ts`,
  `Cargo.lock`. Stage only our hunks: build the blob from HEAD + our change
  (`git hash-object -w`, `git update-index --cacheinfo`), never `git add` those files.
- Builds: `CARGO_TARGET_DIR=<scratchpad>/target cargo … -j 1` (RAM is tight; `target/` dirs
  have been emptied by something outside). Never run `just dev`/`just free-ports`, never stop
  a process; ask the user to restart `just dev` for browser checks.
- One commit per task, message via `git commit -F <scratchpad>/msg.txt`, ending with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **A gateway is down or refuses**: the request that emitted still answers 200; the delivery
   is `failed` with a readable error that holds no token. (Task 2 test.)
2. **Editing a sender with the secret left empty** keeps the stored secret; the list never
   contains it. (Task 3 test.)
3. **Inactive sender or address**: routes to it are skipped, no row, no error. (Task 2 test.)
4. **An existing install upgrades**: today's Telegram token / WhatsApp gateway / email switch
   become personal senders and personal notifications keep arriving. (Task 1 test.)
5. **A Meta sender picked for a team address** is refused with 400. (Task 3 test.)

---

### Task 1: Tables, entities, models, data migration

**Files:**
- Create: `migration/src/m20261130_010000_notification_senders.rs`, `…_020000_notification_addresses.rs`,
  `…_030000_notification_routes.rs`, `…_040000_notification_deliveries.rs`,
  `…_050000_notification_engine_data.rs`
- Create: `src/models/_entities/notification_{senders,addresses,routes,deliveries}.rs`,
  `src/models/notification_{senders,addresses,routes,deliveries}.rs`
- Modify: `migration/src/lib.rs`, `migration/Cargo.toml` (add `uuid = { version = "1.6", features = ["v4"] }`),
  `src/models/mod.rs`, `src/models/_entities/{mod,prelude}.rs`
- Test: `tests/requests/notify.rs` (new, add `mod notify;` to `tests/requests/mod.rs`)

Columns (all tables `create_table` with `id PkAuto`, timestamps; mirror
`m20261126_082247_api_keys.rs`):

| table | columns |
|---|---|
| `notification_senders` | `pid UuidUniq`, `name String`, `channel String` (`telegram`/`whatsapp`/`email`), `provider String` (`telegram`/`fonnte`/`meta`/`gowa`/`smtp`), `config Json` (`phone_number_id`, `base_url`, `username`, `device_id`), `secret Text` (may be empty), `personal Bool`, `active Bool` |
| `notification_addresses` | `pid UuidUniq`, `name String`, `target String`, `thread_id StringNull`, `active Bool`, ref `notification_sender` (restrict delete) |
| `notification_routes` | `event_key String`, ref `notification_address` (cascade); unique index `(event_key, notification_address_id)` |
| `notification_deliveries` | `pid UuidUniq`, `event_key String`, `channel String`, `target String`, `thread_id StringNull`, `title String`, `body TextNull`, `link StringNull`, `status String` (`queued`/`sent`/`failed`), `error TextNull`, `sent_at TimestampWithTimeZoneNull`, nullable refs `notification_sender`, `notification_address`, `user` (all set-null on delete); index on `created_at` |

Refinement of the spec (builder's call): email is a sender too, one row with
`provider = "smtp"` (no secret, uses Pengaturan › Email). Email addresses point at it, and
"send personal notifications by email" is that row's `personal` flag. This replaces the
`notifications.email_enabled` setting.

`…_050000_notification_engine_data` (hand-written, like `m20261128_110500_api_key_scopes.rs`):
- `up`: read `app_settings` rows with `group = 'notifications'`; insert senders:
  SMTP "Email" (`personal` = stored `email_enabled`, default `true`); if `telegram_bot_token`
  non-empty, Telegram "Bot Telegram" `personal = true`; if `whatsapp_provider` is
  `fonnte`/`meta` and `whatsapp_token` non-empty, WhatsApp sender with that provider
  (`phone_number_id` into `config`) `personal = true`. Delete those `app_settings` rows. Rewrite
  `roles.permission_keys`: `core.settings.notifications.read` → the four `.read` keys,
  `.update` → the three `.update` keys (dedupe).
- `down`: the reverse (personal senders back into `app_settings` rows; the new keys back to
  the two old ones).

**Interfaces — Produces:**
- `notification_senders::Model` with `fn config(&self) -> SenderConfig` (serde struct, all
  `String` default empty: `phone_number_id`, `base_url`, `username`, `device_id`).
- `notification_senders::Model::personal_for(db, channel: &str) -> ModelResult<Option<Model>>` (active + personal).
- `notification_addresses::Model::routed(db, event_key: &str) -> ModelResult<Vec<(Model, notification_senders::Model)>>` (route exists, address and sender active).
- `notification_deliveries::ActiveModel::queue(db, NewDelivery) -> ModelResult<Model>` where
  `NewDelivery { event_key, channel, target, thread_id, title, body, link, sender_id, address_id: Option<i64>, user_id: Option<i64> }`;
  `Model::mark(self, db, Result<(), String>) -> ModelResult<Model>` (sent + `sent_at`, or failed + error).

- [ ] **Step 1:** Write `upgrade_turns_old_settings_into_personal_senders`: boot, insert
  `app_settings` rows (`notifications.telegram_bot_token = "123:abc"`,
  `whatsapp_provider = "fonnte"`, `whatsapp_token = "tok"`, `email_enabled = false`), run the
  data migration's `up` against `ctx.db` (`Migration.up(&SchemaManager::new(&ctx.db))`), and assert three
  senders: smtp `personal == false`, telegram `personal` with secret `"123:abc"`, fonnte
  `personal` with secret `"tok"`; no `app_settings` row left in group `notifications`. Also a role
  holding `core.settings.notifications.read` now holds the four `.read` keys.
- [ ] **Step 2:** Run `cargo test --test mod requests::notify -j 1` → fails (no tables).
- [ ] **Step 3:** Write the migrations, entities (copy the shape of `_entities/api_keys.rs`),
  models with `before_save` setting `pid` (as `api_keys.rs`), and the functions above.
- [ ] **Step 4:** Run the test → passes. `cargo clippy --all-targets -j 1 -- -D warnings` clean.
- [ ] **Step 5:** Commit "Notifications: senders, addresses, routes and deliveries tables".

### Task 2: Event catalog, `emit`, the worker

**Files:**
- Modify: `src/models/notifications.rs` (bell model: add `EVENTS`, `Kind`, `emit`; remove `send`)
- Rewrite: `src/workers/outbound_message.rs`
- Modify: `src/controllers/auth.rs` (2 calls), `src/controllers/users.rs` (2 calls + activate/deactivate),
  `src/controllers/v1_users.rs` (activate/deactivate), `src/models/app_settings.rs` (drop the
  `notifications` group, its 5 definitions, `WHATSAPP_PROVIDERS`, `WhatsApp`, `notify_by_email`,
  `telegram_token`, `whatsapp`), `src/controllers/settings.rs` (drop `test_notifications`,
  `ChannelResult` helpers and its route), `src/models/roles.rs` (`PERMISSIONS`), `src/views/me.rs` (`MENU`),
  `src/fixtures/roles.yaml`
- Test: `tests/requests/notify.rs`, unit tests in `src/workers/outbound_message.rs`

**Interfaces — Consumes:** Task 1. **Produces:**
- `pub enum Kind { Personal, Team }`; `pub const EVENTS: &[(&str, Kind, &str)]`:
  - `("core.account.security.password_changed", Personal, "Kata sandi diganti")`
  - `("core.account.security.mfa_disabled", Personal, "Verifikasi dua langkah dimatikan")`
  - `("core.iam.users.roles_changed", Personal, "Peran pengguna diubah")`
  - `("core.iam.users.password_reset", Personal, "Kata sandi diatur ulang admin")`
  - `("core.iam.users.deactivated", Team, "Pengguna dinonaktifkan")`
  - `("core.iam.users.activated", Team, "Pengguna diaktifkan kembali")`
- `pub struct Message<'a> { pub title: &'a str, pub body: Option<&'a str>, pub url: Option<&'a str> }` (the old `Notice`).
- `pub async fn emit(ctx: &AppContext, key: &str, message: &Message<'_>, recipient: Option<&users::Model>) -> Result<()>`:
  unknown key → `Error::Message`; Personal requires `recipient` (bell row, then a delivery per
  personal sender the user has an address for: smtp → `user.email`, telegram →
  `telegram_chat_id`, whatsapp → `whatsapp_number`); Team ignores `recipient` and queues one
  delivery per `notification_addresses::Model::routed`. `link` = `server.full_url() + url`.
- `outbound_message::WorkerArgs { pub delivery: Uuid }`; `perform` loads the delivery and its
  sender, sends, `mark`s, returns `Ok(())` even when the send failed (no queue retries of a
  refused message).
- `pub fn request(client: &reqwest::Client, sender: &notification_senders::Model, target: &str, thread_id: Option<&str>, text: &str) -> reqwest::RequestBuilder`:
  - telegram: `POST https://api.telegram.org/bot{secret}/sendMessage`, json `{chat_id, text}` + `message_thread_id` (number) when set;
  - fonnte: `POST https://api.fonnte.com/send`, header `Authorization: {secret}`, form `target`, `message`;
  - meta: as today (`graph.facebook.com/v21.0/{phone_number_id}/messages`, bearer);
  - gowa: `POST {base_url}/send/message` (trim trailing `/`), json `{phone, message}` where a
    bare number becomes `{digits}@s.whatsapp.net` and a `…@g.us` group stays; basic auth
    `username`/`secret` when `username` is set; header `X-Device-Id` when `device_id` is set.
  smtp does not use `request`: the worker calls `Account::send_now(ctx, Template::Notification, target, json!({title, body, link}))`.
  A 2xx answer whose body has `"status":false` (Fonnte) counts as refused.
- `MENU`: new group `const NOTIFY: Option<&str> = Some("Notifikasi");` entries
  `core.notifications.senders` "Pengirim" `/core/notifications/senders` icon `send`,
  `.addresses` "Alamat" `/core/notifications/addresses` `at-sign`, `.routes` "Aturan"
  `/core/notifications/routes` `route`, `.deliveries` "Riwayat" `/core/notifications/deliveries`
  `history`; remove `core.settings.notifications`. `PERMISSIONS` swaps in the seven keys
  (Indonesian descriptions, e.g. "Mengelola alamat penerima notifikasi"). Fixture roles: what
  held `core.settings.notifications.read`/`.update` gets the new sets.

- [ ] **Step 1: Unit tests** in `outbound_message.rs`: `telegram_topic_goes_in_message_thread_id`
  (built request URL ends `/sendMessage`, JSON has `"message_thread_id":42`),
  `gowa_turns_numbers_into_jids_and_sends_device` (`6281…` → `"6281…@s.whatsapp.net"`,
  `"1203…@g.us"` unchanged, `X-Device-Id: hp-1`, basic auth header present),
  `fonnte_status_false_is_refused` (`is_refused(200, r#"{"status":false}"#)`).
- [ ] **Step 2: Request tests** in `tests/requests/notify.rs`, with a local axum server on
  `127.0.0.1:0` that records bodies and answers `{"code":"SUCCESS"}`:
  - `a_team_event_reaches_its_routed_addresses`: GOWA sender at the mock, address
    `"Developer"` target `120363@g.us`, route `core.iam.users.deactivated`; deactivate an
    employee via `/api/internal/users/{pid}/deactivate` → 200, mock got one body with
    `"phone":"120363@g.us"` and the user's name in `message`, one delivery `sent`.
  - `a_dead_gateway_fails_the_delivery_not_the_request`: GOWA `base_url`
    `http://127.0.0.1:9`, telegram sender with secret `"999:SECRET"` and route too → deactivate
    answers 200; both deliveries `failed`, errors non-empty and not containing `"SECRET"`.
  - `inactive_addresses_and_senders_are_skipped`: address inactive, other address's sender
    inactive → zero deliveries.
  - `personal_events_go_to_the_user_only`: change own password → bell row, smtp delivery to
    the user's email, no team delivery even with a route row for that key inserted directly.
- [ ] **Step 3:** Run → fail. **Step 4:** implement. **Step 5:** run all request + lib tests,
  clippy, fmt → pass (update `tests/requests/notifications.rs` and `settings.rs` tests that used
  the removed test endpoint / `core.settings.notifications`).
- [ ] **Step 6:** Commit "Notifications: one engine, events in code, every send logged".

### Task 3: Admin API `/api/internal/notify/`

**Files:**
- Create: `src/controllers/notify.rs`, `src/views/notify.rs` (ts-rs export)
- Modify: `src/controllers/mod.rs`, `src/views/mod.rs`, `src/app.rs`
- Test: `tests/requests/notify.rs`

**Interfaces — Produces (camelCase JSON, ids are `pid`):**

| Route | Permission | Body / answer |
|---|---|---|
| `GET /senders` | senders.read | `SenderResponse { id, name, channel, provider, phoneNumberId, baseUrl, username, deviceId, hasSecret, personal, active, addressCount }` |
| `POST /senders`, `PUT /senders/{id}` | senders.update | `SenderParams { name, provider, phoneNumberId, baseUrl, username, deviceId, secret, personal, active }`; empty `secret` on PUT keeps the stored one; `personal = true` clears it on the channel's other senders; second smtp sender → 400 |
| `DELETE /senders/{id}` | senders.update | 409 `conflict` while addresses use it; smtp row cannot be deleted (400) |
| `GET /addresses` | addresses.read | `AddressResponse { id, name, senderId, senderName, channel, target, threadId, active, events: Vec<String> }` |
| `POST /addresses`, `PUT /addresses/{id}`, `DELETE /addresses/{id}` | addresses.update | `AddressParams { name, senderId, target, threadId, active }`; target validated per channel (telegram: `normalize_telegram_chat_id` or `@name`; whatsapp: `normalize_whatsapp` or `^\d+(-\d+)?@g\.us$`; email: valid address); meta sender → 400 |
| `POST /addresses/{id}/test` | addresses.update | sends now (not queued) through `outbound_message::send_now(ctx, &delivery)`, logs a delivery with key `core.notifications.test`, answers `{ ok, message }` |
| `GET /events` | routes.read | `EventRoutes { key, module, description, addressIds }` for Team events only |
| `PUT /events/{key}` | routes.update | `{ addressIds }` replaces the routes of a Team event; Personal or unknown key → 400 |
| `GET /deliveries?from&to&status&channel&event&page&pageSize` | deliveries.read | `{ items: DeliveryResponse[], total }` like the audit log, newest first; `DeliveryResponse { id, eventKey, channel, target, title, status, error, addressName, userName, createdAt, sentAt }` |

Every write audit-logged (`notify.sender.created` / `updated` / `deleted`,
`notify.address.*`, `notify.routes.updated`) with the name as target; details never hold a secret.

- [ ] **Step 1:** Tests: `senders_never_return_their_secret` (create with secret, list text has
  no secret, `hasSecret` true; PUT with `secret: ""` then test send still authenticates at the
  mock), `meta_senders_cannot_serve_team_addresses` (400), `routes_only_take_team_events`
  (PUT personal key → 400; team key → GET shows the ids), `each_page_has_its_own_permission`
  (role with only `deliveries.read`: GET deliveries 200, GET senders 403),
  `deliveries_filter_by_range_and_status`.
- [ ] **Step 2:** fail → **Step 3:** implement → **Step 4:** pass, plus `tests/requests/routes.rs`
  still passes → **Step 5:** commit "Notifications: admin API for senders, addresses, rules and history".

### Task 4: SPA pages

**Files:**
- Create: `frontend/src/modules/core/notifications/{senders-page,addresses-page,routes-page,deliveries-page}.tsx`,
  `frontend/src/routes/_app/core/notifications/{senders,addresses,routes,deliveries}/index.tsx`
- Modify: `frontend/src/bindings/*` (generated), `frontend/src/lib/api-types.ts`, `frontend/src/lib/rbac.ts`,
  `frontend/src/lib/menu-icons.ts` (`send`, `at-sign`, `route` if missing),
  `frontend/src/modules/core/settings/settings-page.tsx` (remove the test button block),
  `frontend/src/modules/core/account/contacts-card.tsx` (hint: "Dipakai bot dan akun WhatsApp yang ditandai untuk notifikasi pribadi.")

Reference pages: `modules/core/api-keys/api-keys-page.tsx` (DataTable + create dialog),
`modules/core/audit/audit-log-page.tsx` (ServerDataTable + DateRangeFilter).

- **Pengirim:** DataTable (Nama, Saluran badge, Penyedia, "Pribadi" badge, Aktif switch saving
  at once, jumlah alamat). Dialog form (`useAppForm`, zod): provider select drives which fields
  show (Telegram: token; Fonnte: token; Meta: token + phone number id; GOWA: base URL,
  username, password, device id; SMTP: no fields, link to Pengaturan › Email). Secret field
  placeholder "Tersimpan — kosongkan untuk tidak mengubah" when `hasSecret`.
- **Alamat:** DataTable (Nama, Pengirim, Tujuan + topik, Kejadian count, Aktif). Dialog: sender
  `OptionSelect` (Meta excluded), target with per-channel help text, topic field only for
  Telegram. Row action "Uji kirim" → toast with `message`. Bulk delete via `SelectionBar`.
- **Aturan:** events grouped by module (`group` on `OptionSelect`-style headings); each row:
  description, key in muted mono, multi-select of addresses (Popover + Command with checkboxes),
  saving on close. `EmptyState` pointing to Alamat when there are no addresses.
- **Riwayat:** ServerDataTable, `DateRangeFilter` `lastDays(7)`, faceted filters status/channel,
  row click opens a `Sheet` with title, target, error.

- [ ] **Step 1:** `bun run tsc -b --noEmit` (from `frontend/`) passes; both AGENTS.md greps list only allowed exceptions.
- [ ] **Step 2:** Ask the user to restart `just dev`; in the browser: create a GOWA or Telegram
  sender, an address, route `core.iam.users.deactivated`, deactivate a test user, see the row
  in Riwayat; Pengaturan no longer shows Notifikasi.
- [ ] **Step 3:** Commit "Notifications: Pengirim, Alamat, Aturan and Riwayat pages".

### Task 5: Docs

**Files:** `AGENTS.md` (new section "Notifications": add an event to `EVENTS`, call `emit`,
personal vs team, keys renamed only by migration), `README.md` (feature bullet), spec "As built".

- [ ] **Step 1:** Write. **Step 2:** `just check`-equivalent (fmt, clippy, tests, tsc) green.
  **Step 3:** Commit "Docs: the notification engine".

## Not in this plan

- Pruning old deliveries (`ponytail:` note on the deliveries model; add a scheduler job when the table grows).
- Retry/"Kirim ulang", quiet hours, templates, the database backup itself.
