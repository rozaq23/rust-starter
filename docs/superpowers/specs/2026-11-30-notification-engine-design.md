# Notification engine: senders, addresses, routes

Status: approved ("oke setuju, lanjut", 2026-11-30).

## Why

Notifications today are only personal: four events (password changed, 2FA off, roles
changed, password reset by admin) go to one user through the bell, email, and the
Telegram chat id / WhatsApp number the user typed in Profil, using the one Telegram token
and one WhatsApp gateway set in Pengaturan › Notifikasi.

The user wants notifications to be **the app's engine**: any module that produces
something worth telling calls one function, and the engine decides where it goes and on
which channel. Example from the user: an automatic database backup posts to the
"Developer" Telegram group, topic "Backup". Teams read those, not one account.

## Goals

- One call for modules: `notify::emit(ctx, "<event key>", message, recipient)`.
- **Events are declared in code** (they need code that fires them), grouped by module, in a
  catalog like `PERMISSIONS`. Key shape follows the permission rule,
  `module.group.menu.event`, e.g. `core.iam.users.deactivated`.
- **Senders, many of each:**
  - Telegram bots (token).
  - WhatsApp accounts, provider **Fonnte, Meta Cloud API, or GOWA**
    (go-whatsapp-web-multidevice, self-hosted: base URL + optional basic auth).
  - Email: the existing SMTP from Pengaturan › Email (one, "as usual").
- **Addresses, many:** a sender plus where it delivers:
  - Telegram: private chat, group, **topic in a group** (`message_thread_id`), or channel.
  - WhatsApp: a number or a group, through **Fonnte or GOWA only**. Meta Cloud API senders
    serve personal notifications only, as today: Meta refuses free text outside the 24 hours
    after the recipient's last reply, so team alerts would almost always fail. Templates for
    Meta are out of scope. *(User's choice, "oke lanjut" to the recommended option,
    2026-11-30.)*
  - Email: an address.
- **Routes:** for each event, the admin picks which addresses get it. One event can go to
  several addresses on several channels.
- **Personal notifications stay** (bell + user's own email/Telegram/WhatsApp). One Telegram
  bot and one WhatsApp account are marked as the sender for personal messages; email for
  personal messages keeps its on/off switch.
- **Delivery log:** every outgoing message is a row: event, address, status
  (queued / sent / failed), error text, time.
- **Test send** per address, reporting the gateway's answer on the spot.
- Its own sidebar group **Notifikasi**.

## Non-goals (for now)

- The database backup itself. It does not exist in this app yet; it is a separate piece of
  work that will emit `…backup.succeeded` / `…backup.failed` through this engine.
- Message templates editable by admins: text comes from the module that emits.
- Per-route conditions (quiet hours, "only failures", rate limits), retries beyond what the
  queue already does, a "send again" button.
- Several SMTP servers. Moving Pengaturan › Email (it also sends password-reset mail).
- Users picking which personal notifications they want.
- Touching the other session's webhook work. The delivery log only mirrors its idea.

## Anti-goals

- A token or password ever coming back to the browser (write-only, like `Kind::Secret`).
- A broken gateway failing the request that emitted the event: sending is always queued.
- Existing setups silently stopping: today's token/gateway values move into sender rows.
- Events the admin cannot see: an event key missing from the catalog is a test failure.

## Approaches considered

- **A. Senders + addresses, each address ticks the events it receives.** Fewest pieces,
  but the user thinks per event ("where does this module's notification go"), not per
  address.
- **B. Senders + addresses + routes viewed per event (chosen).** Same data as A stored as a
  join table `(event_key, address)`, shown as one page listing events grouped by module,
  each with the addresses it goes to. Matches how the user described the engine; the join
  table also gives the per-address view for free.
- **C. Everything inside the existing key-value settings.** No migrations, but bot and
  address lists would be JSON text, and a delivery log cannot live there. Dropped.

## Design

### Data (new tables)

| Table | Holds |
|---|---|
| `notification_senders` | `pid`, `name`, `channel` (`telegram`/`whatsapp`), `provider` (`telegram`, `fonnte`, `meta`, `gowa`), `config` json (non-secret: Meta phone number id, GOWA base URL / username), `secret` (token or GOWA password, never serialized), `personal` bool (at most one per channel), `active` bool |
| `notification_addresses` | `pid`, `name` ("Developer / Backup"), `channel` (`telegram`/`whatsapp`/`email`), `sender_id` (null for email), `target` (chat id, `@channel`, number, group id, or email), `thread_id` (Telegram topic, optional), `active` |
| `notification_routes` | `event_key`, `address_id` (unique together) |
| `notification_deliveries` | `pid`, `event_key`, `address_id` (null for personal), `user_id` (personal), `channel`, `status`, `error`, `created_at`, `sent_at` |

Data migration: today's `notifications.telegram_bot_token` becomes a Telegram sender marked
`personal`; today's WhatsApp provider/token/phone id becomes a WhatsApp sender marked
`personal`; the old setting definitions are removed (keep `email_enabled`), with a `down`.

### Engine

- `src/models/notification_events.rs`: `EVENTS: &[(key, kind, Indonesian description)]`;
  the module is the key's first part. Keys are four parts, `module.group.menu.event`, lowercase
  with `_`; unlike permissions the prefix need not be a sidebar entry (a backup has no page).
  The catalog test checks shape and uniqueness. Keys are stored in `notification_routes`, so a
  rename needs a migration, as for permissions. *(Builder-check, my call.)*
- **An event is either personal or team** (`kind`), never both. *(Builder-check, my call:
  personal texts speak to "you" and would read wrong in a group.)*
  - Personal: the four existing ones, e.g. `core.account.security.password_changed`. They go
    to the recipient only and are not listed on Aturan.
  - Team: listed on Aturan, sent to routes. First ones: `core.iam.users.deactivated` /
    `activated`, which already happen in `users.rs` and `v1_users.rs`, so a team route is
    useful on day one. They do **not** notify the affected user. That user gets nothing
    today, and a deactivated account cannot read the bell.
  - A module that wants both emits two events, each with its own text.
- `emit(ctx, key, &Message { title, body, url }, recipient: Option<&users::Model>)`:
  - personal event → `recipient` required → today's path (bell row, email if on, the
    personal Telegram/WhatsApp senders to the user's own contacts);
  - team event → every active route of `key` with an active address → one delivery row
    (holding the text to send) + one queued job. Email deliveries are logged the same way.
- Worker `outbound_message` takes a delivery pid, sends through the address's sender
  (per provider), and marks the row sent or failed with the error (token never in it).
- `notifications::Model::send` callers move to `emit`.

### Pages (sidebar group "Notifikasi", before Pengaturan)

| Page | What it does | Permission |
|---|---|---|
| Pengirim | list/create/edit/disable bots and WhatsApp accounts; card for personal-notification settings (email on/off, which bot / account) | `core.notifications.senders.read` / `.update` |
| Alamat | list/create/edit/disable addresses; "Uji kirim" per row | `core.notifications.addresses.read` / `.update` |
| Aturan | events grouped by module, each with a multi-select of addresses | `core.notifications.routes.read` / `.update` |
| Riwayat | delivery log, `DateRangeFilter` (last 7 days), filter by status / channel / event | `core.notifications.deliveries.read` |

Pengaturan › Notifikasi goes away. The `core.settings.notifications.*` keys are rewritten to
the new ones by a migration on `roles.permission_keys` (with a `down`): `.read` → all four
`.read`, `.update` → the three `.update`. Fixture roles updated. Every write is audit-logged.

All of it under `/api/internal/notifications/...`; nothing on `/api/v1` yet.

## Left to the builder

- Exact GOWA request shape (send endpoint, group JID format, multi-device header if the
  version needs one): check GOWA's own API docs; store whatever it needs in `config`.
- Validation of targets per provider (Telegram id / `@name`, number normalization reusing
  `users::normalize_whatsapp`, group id formats).
- Whether deliveries are pruned after N days (a scheduler job), and N.
- Table/column details, indexes, view shapes, UI layout within the AGENTS.md rules.

## As built (2026-12-01)

- Commits: tables and data migration (inside a6fffd2), engine + admin API (622c171), pages
  (c9ead35), docs.
- The engine is `notifications::emit` in `src/models/notifications.rs` (not a separate
  `notification_events.rs`); events are in `EVENTS` there.
- Email is a sender too: one `smtp` row (cannot be deleted or re-provided). Its Pribadi flag
  replaces the old "send by email" switch.
- The API is `/api/internal/notify/...` (`/api/internal/notifications` stays the bell).
- Deliveries keep sender/address/user as plain ids plus a `recipient` name, so the log reads
  the same after a sender or address is deleted.
- Telegram senders take an optional `base_url` (self-hosted Bot API server).
- The personal-notification settings are the Pribadi flag on each sender, not a separate card.
- Alamat has no bulk delete; each delete is confirmed per row.
- Deliveries are never pruned yet (`ponytail:` note on the model).
