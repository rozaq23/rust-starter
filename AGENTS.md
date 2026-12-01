# Agent guide for this Loco app

This is a [Loco](https://loco.rs) app — **Rails for Rust**. When you are unsure
how something should work here, the answer is almost always "the way Rails does
it." Where Loco diverges, it is because Rust forced it.

## Read this first

A complete Loco skill ships with this app at **`.claude/skills/loco/`**, matched
to the exact `loco-rs` version in `Cargo.toml`:

| File | What it gives you |
|---|---|
| `.claude/skills/loco/SKILL.md` | start here — the router, `AppContext`, project layout, CLI |
| `.claude/skills/loco/doctrine.md` | what good Loco code looks like; read before writing any |
| `.claude/skills/loco/api-index.md` | every public `loco_rs` symbol, generated from rustdoc — **check here before guessing an API name** |
| `.claude/skills/loco/recipes/` | how to add a model, endpoint, worker, task, mailer, middleware, auth, tests |

If your tool supports Agent Skills, it will load `SKILL.md` automatically. If
not, read it directly — it is a normal markdown file.

## The three rules that prevent most mistakes

1. **Generate, then edit.** `cargo loco generate <thing>` writes the file *and*
   the wiring. Rust has no autoloading; hand-wiring is how "the handler exists
   but 404s" happens.
2. **Use the batteries.** This app already has an ORM, queue, scheduler, mailer,
   task runner, storage, cache, and test harness. Adding a crate for something
   Loco already does is the most common mistake.
3. **Fat model, slim controller.** Domain logic on the model; handlers parse,
   call a model method, and render.

## Layering (clean architecture, the Loco way)

This project wants clear layers, but expressed through Loco's own layout — **no
`services/` or `repositories/` folders and no repository traits**: generators
write to the fixed layout, and SeaORM already is the repository.

| Layer | Lives in | Holds |
|---|---|---|
| Delivery | `src/controllers/` | parse input → `access::authorize` → one or two model calls → render a view. No business rules. |
| Presentation | `src/views/` (exported to `frontend/src/bindings/` by ts-rs) | response DTOs; never serialize an entity |
| Use cases / domain | `impl Model` / `impl ActiveModel` in `src/models/<name>.rs` | business rules, workflows, validation (`Validatable`) |
| Persistence | SeaORM entities (`_entities/`, generated) + finders on the model | queries; no raw `Entity::find()` in controllers |
| Side effects | `src/workers/`, `src/tasks/`, `src/mailers/` | background jobs, CLI, email |
| Config | `config/*.yaml` → `src/data/settings.rs` | settings; no `std::env::var` |

**Ids:** primary keys stay integer (fast joins, what the generators produce). Anything
that leaves the API — JSON `id` fields, URL params, query filters — is the row's UUID
`pid` (`ColType::UuidUniq`, set in `before_save`, looked up with `find_by_pid`). Never
expose an integer id.

**Databases:** SQLite in local development, Postgres + Redis (job queue, cache) in
production. Write queries that behave the same on both — e.g. `LOWER(col) LIKE` instead of
`contains` for case-insensitive search, real JSON values (not strings) for `json` columns.

Keep layering zero-cost: plain functions and static dispatch (no `dyn` repository
objects, no extra queries per layer). Shared per-request checks live in
`src/controllers/access.rs`.

## Permissions: `module.group.menu.action`

Every permission key says where it lives in the sidebar, in English:
`core.iam.users.read`, `core.content.media.create`, `core.settings.email.update`.

- **The prefix is a menu.** Everything before the action is the key of the sidebar entry
  the permission belongs to (`MENU` in `src/views/me.rs`; entry keys have the same
  `module.group.menu` shape, e.g. `core.iam.users`). The Permission page and the role
  editor file each permission under its menu by that prefix alone, so a key whose prefix
  matches no entry is invisible there, and the catalog test fails.
- **Module** = the rail section key (`core`); **group** = the menu group in English
  (`iam` for Identity & Access, `content` for Konten, `settings` for Pengaturan);
  **menu** = the page in English, plural for lists (`users`, `announcements`, `api_keys`);
  **action** = `read`, `create`, `update`, `delete`, or a specific verb when that is what
  the endpoint does (`assign`, `impersonate`, `manage`). Lowercase, `_` between words.
- **One page, its own permissions.** Each settings page has its own pair
  (`core.settings.<page>.read`/`update`), never one key shared by several pages. A menu
  entry is gated by its `.read` key (or its only key, e.g. `api_keys.manage`).
- **Adding one:** a row `(key, Indonesian description)` in `PERMISSIONS`
  (`src/models/roles.rs`), the check in the controller (`access::authorize(&ctx, &auth,
  "core.content.media.create")`, or `access::grants` + `require` when the permission
  depends on the input, as `/api/internal/settings` does per page), the constant in
  `frontend/src/lib/rbac.ts` if the UI needs it, and a new page's `MENU` entry. Give the
  demo roles in `src/fixtures/roles.yaml` what they should hold.
- **Renaming or splitting a key** needs a migration that rewrites the keys stored on
  `roles.permission_keys` (with a `down`), as `m20261128_010000_structured_permission_keys`
  does; otherwise existing roles silently lose access. API keys do not store permission keys
  (they carry scopes, see "API surfaces"), but `SCOPES` names the permission behind each
  scope, so update it too.
- **Role keys** are not typed by people: the role editor builds them from Kelompok and Nama
  (`Admin` + `Agen Dukungan` → `admin_agen_dukungan`) and checks they are free before saving.

## API surfaces: `/api/internal` and `/api/v1`

The SPA and the backend ship together, so the API the SPA calls changes freely. Other systems
(an HRIS, scripts) need an API that stays put. So there are two, with a wall between them:

| Prefix | Who calls it | Accepts | Promise |
|---|---|---|---|
| `/api/internal/<resource>/` | this SPA | login tokens (or none, for sign-in endpoints) | none |
| `/api/v1/<resource>/` | other systems | API keys (`Bearer sk_…`) only | stable |

- **The wall** is `access::api_key_auth` (middleware): a key outside `/api/v1` gets 403, and
  `/api/v1` refuses login tokens with 401. `access::current_user` / `authorize` also refuse a
  token minted from a key. Do not add a second way in.
- **Pick the prefix when you add an endpoint.** `cargo loco generate controller` writes
  `api/<name>`; edit it to `api/internal/<name>/` (or `api/v1/<name>/`). The route test
  (`tests/requests/routes.rs`) fails for anything else. Media files are served outside both,
  at `/files/{id}`, so copied links survive API changes.
- **`/api/v1` has its own views** (`src/views/v1_*.rs`, plain serde, snake_case, not exported
  to the SPA). Never return an internal view there: the next SPA change would silently break
  integrations. Fields are only added; renaming or removing one, or changing what it means,
  is `/api/v2`. Errors keep the `{ error, description }` body, in English.
- **Scopes, not permissions.** A key carries public scopes from `SCOPES`
  (`src/models/api_keys.rs`), each naming the internal permission its owner must hold. A v1
  handler starts with `access::api_client(&ctx, &auth, "<scope>")`, which also checks that the
  owner still holds that permission and `core.settings.api_keys.manage`. A new public endpoint
  adds its scope there (with its Indonesian description for the create dialog).
- **Business rules stay on the model**, shared by both controllers (`users::Model::set_status`);
  each controller keeps its own guards (v1 refuses super admins and the key's owner).
- **Anything v1 shows must move `updated_at`** when it changes (integrations sync by
  `updated_since`), including changes made elsewhere, as role renames do for their users.

## Notifications: emit an event, the admin routes it

Anything a module wants to tell goes through one call; never send Telegram/WhatsApp/email
yourself, and never add a gateway setting to `app_settings`.

```rust
notifications::emit(&ctx, "core.iam.users.deactivated", &notifications::Message {
    title: "Pengguna dinonaktifkan",
    body: Some(&body),
    url: Some("/core/users"),
}, None).await?;
```

- **Declare the event** in `EVENTS` (`src/models/notifications.rs`): `(key, kind, Indonesian
  description)`. Keys are `module.group.menu.event` (the module groups them on Aturan; unlike
  permissions the prefix need not be a menu). An unknown key is an error, not a silent no-op.
- **Personal or team, never both.** A personal event speaks to "you" and needs a `recipient`:
  it lands in the bell and goes to the user's own email/Telegram/WhatsApp through the senders
  marked Pribadi. A team event ignores `recipient` and goes to the addresses routed to it on
  Notifikasi › Aturan. Something both the user and a team should hear is two events.
- **Never fails the caller** on a gateway: each destination is a `notification_deliveries` row
  sent by the `outbound_message` worker and marked `sent`/`failed` (Notifikasi › Riwayat).
  Errors shown there must not contain a token (`reqwest::Error::without_url`).
- **Team keys are stored on routes**, so renaming one needs a migration, as permission keys do.
- **Providers** live in `outbound_message::request`: Telegram (topics via
  `message_thread_id`), Fonnte, Meta (personal only: it cannot start a conversation), GOWA
  (`POST {base}/send/message`, basic auth, `X-Device-Id`), SMTP (Pengaturan › Email).

## Frontend UI: shadcn/ui only

Every piece of UI in `frontend/` is built from the shadcn/ui components in
`frontend/src/components/ui/`, so the whole app looks and behaves the same.

- **Never hand-roll an element shadcn has.** No raw `<button>`, `<select>`, `<input>`,
  `<textarea>`, `<label>`, checkbox/radio, `<table>`, dialog, tooltip, popover, or
  alert box built from a styled `<div>`. Use `Button`, `Select`, `Input`, `Textarea`,
  `Label`, `Checkbox`, `Switch`, `Table`, `Dialog`/`AlertDialog`, `Tooltip`, `Popover`,
  `Alert`, `Badge`, `Card`, `Skeleton`, `Sheet`, `DropdownMenu`, `Command`.
- **Clickable rows, tiles and links-as-buttons** are still `Button` (`variant="ghost"`,
  `"outline"` or `"link"`, plus `asChild` around a router `Link`), with `h-auto` and layout
  classes added. Do not copy shadcn's focus/hover classes onto a raw element.
- **Missing component?** Add it with `bunx shadcn@latest add <name>` (from `frontend/`), then
  check the new file imports `cn` from `@/lib/utils`. The CLI has written `from "cn"` and
  installed a stray `cn` package; fix the import and `bun remove cn` if that happens.
- **Customise through variants**, not one-off class strings: add a variant to the
  component in `components/ui/` (as `Alert` has `warning`/`info`) instead of copying the
  same long `className` into several pages.
- **No browser-native pickers either.** Wrapping one in `Input` does not make it shadcn:
  `type="date"`, `"datetime-local"`, `"month"`, `"week"` open the browser's own popup, which
  ignores the theme. Dates go through `DateTimePicker` (`components/date-time-picker.tsx`,
  shadcn `Calendar` in a `Popover`, time in a `Popover` of hour and minute columns); build a date-only one
  the same way when needed. `type="time"` is native too: reuse that time Popover.
- **Long lists get a search box.** Pick options with `OptionSelect`
  (`components/ui/combobox.tsx`): a plain `Select` up to 8 options, a searchable
  `Combobox` (Popover + Command, substring match on the label) beyond that. Use it for
  any list that can grow (actions, roles, time zones, years); a raw `Select` is only for a
  fixed handful of options. Options may carry a `group` for headings.
- **Libraries render elements too.** The grep below only sees our own JSX. When a library
  draws its own `<select>`, `<input>` or `<button>` (DayPicker's month/year dropdown did),
  pass it shadcn replacements through its components prop, as `Calendar` does with
  `Dropdown`, and open the UI in a browser to check.
- **Allowed raw elements:** a hidden `<input type="file">` opened by a `Button`, and
  `<input type="color">` (shadcn has neither). Semantic tags (`ul`, `nav`, `fieldset`,
  `section`) are fine.
- Check before finishing: from `frontend/`, both should list only the exceptions above:
  `grep -rnE '<(button|input|select|textarea|label)(\s|$|>)' src --include=*.tsx | grep -v components/ui/`
  `grep -rnE 'type="(date|datetime-local|month|week|time)"' src --include=*.tsx | grep -v components/ui/`

### Forms: TanStack Form, always

Every form, whatever its size (login, a one-field dialog, a settings sheet), is a
`useAppForm` from `frontend/src/components/form.tsx` (TanStack Form wired to shadcn). No
`useState` per field, no hand-written "is it valid" checks before a mutation, no
`toast.error` for a field mistake.

- **Values** in `defaultValues`; **validation** as a zod schema in `validators.onSubmit`
  (or `onChange`/`onBlur` where instant feedback helps), with the Indonesian message on the
  rule; **the request** in `onSubmit`, awaiting `mutateAsync`. Server errors still go to a
  toast; a field the server rejects can be marked with `formApi.setFieldMeta`.
- **Markup:** a real `<form noValidate onSubmit={submitHandler(form)}>` (Enter submits;
  `noValidate` stops the browser's own validation bubbles, zod reports instead), fields as
  `<form.AppField name>{(f) => <f.TextField label … />}</form.AppField>` (also
  `NumberField`, `TextareaField`, `SelectField`, `DateTimeField`, `SwitchField`,
  `CheckboxField`), and `<form.AppForm><form.SubmitButton>` for submit. Other buttons in
  the form are `type="button"`. In a dialog, put the `<form>` inside `DialogContent`
  around header, fields and footer.
- **A control with no field component** (role checkboxes, a permission picker, a media
  picker) goes in `<form.AppField name>{(field) => …}</form.AppField>`, driven by
  `field.state.value` / `field.handleChange`, with `<FieldErrors />` under it (plain
  `form.Field` has no field context, so `FieldErrors` would throw there). A control
  used in more than one form becomes a field component in `form.tsx`.
- **Not forms:** a search box or filter bar that only narrows a list, and one-click actions
  (a switch that saves immediately, a delete confirm). Those stay plain controlled inputs.
- Reference: `modules/core/iam/user-password-dialog.tsx`.

### Tables: TanStack Table, infinite scroll

Every list of rows is a TanStack Table through `components/data-table/`, never a bare
shadcn `Table` filled by hand.

- `ServerDataTable` when the server filters and pages (users, audit log): the page keeps
  `page` state, asks the API for `pageSize: INFINITE_PAGE_SIZE` (50), and resets to page 1
  on any filter change. `DataTable` when the endpoint returns the whole list (roles,
  announcements, API keys); it reveals 50 rows at a time.
- **No pager.** Both load the next 50 rows as the reader scrolls to the end; rows that
  shift across a page boundary show once (de-duplicated by `getRowId`, so always pass it).
- **Dated lists** (logs, transactions, anything with a "when" users filter on) lead the
  toolbar with `DateRangeFilter` via `DataTableToolbar`'s `leading` prop, start on
  `lastDays(7)`, and send `rangeToQuery(range)` (`from` inclusive, `to` exclusive) to an
  endpoint that filters `created_at` with them. Other filters work inside that range.
- **Bulk actions float.** Selected rows bring up `SelectionBar`
  (`components/shared/selection-bar.tsx`), pinned to the bottom of the page and centred on the
  content, so the actions stay in reach however far the list scrolls: the count, each action as
  a ghost `Button` (icon + label; destructive ones `text-destructive`), and × / Esc to clear.
  `DataTableToolbar` draws it from `bulkActions` / `selectionActions`; any other multi-select
  (Media's grid, with `contained`) uses the same component. No selection bar above the table
  that scrolls away, and no "Aksi Massal" dropdown hiding the actions.
- Columns are `ColumnDef<Row>` from `data-table/column-def`; row details open from
  `onRowClick` (a `Sheet` or a page), not from rows expanded inside the table.
- A list with no rows at all shows `EmptyState` instead of the table; a filter that
  matches nothing keeps the table and its `emptyMessage`.
- Reference: `modules/core/audit/audit-log-page.tsx`.

### Look and layout rules

- **Use the theme tokens, never fixed values.** Corners are `rounded-sm/md/lg` (they
  follow `--radius`), pills are `rounded-(--radius-pill)`, not `rounded-full` or
  `rounded-[4px]`; full borders are `border` (width follows `--border-w`). Sheets that hold
  content (cards, sections, tables, stat strips) carry `shadow-(--shadow-card)`. This is
  what lets Pengaturan › Tampilan › Gaya (Brutal, Lembut, Terminal, …) restyle every page.
  Colours come from tokens (`bg-primary`, `text-muted-foreground`, `bg-success/10`), never
  hex or Tailwind palette colours (`bg-blue-500`).
- **Empty pages:** `EmptyState` (`components/shared/empty-state.tsx`) when a list has no
  rows. It fills the free space down to the footer without scrolling (its parent must be a
  flex column) and shows the illustration with the page's icon. If the page has a create
  or upload action, pass the same button as `action`, so it is also inside the card.
- **Theme previews** in Pengaturan › Tampilan apply app-wide as soon as an option is
  clicked and only become everyone's after Simpan; leaving without saving restores the
  saved one. Any new appearance setting behaves the same way.
- **Back-to-top** (`components/layout/back-to-top.tsx`) stays visible from 600px of scroll
  down to the very bottom; it sits in the corner over the footer, so keep that corner of
  the footer free.

## Before you call it done

```sh
just check   # cargo fmt, clippy -D warnings, cargo test, frontend type-check
```

Project commands live in the `justfile` (`just` lists them).

## More

- Docs: <https://loco.rs/docs/>
- Framework agent guide: <https://loco.rs/AGENTS.md>
