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
  shadcn `Calendar` in a `Popover`); build a date-only one the same way when needed. The
  only native pickers allowed are the time field inside `DateTimePicker` (its popup
  indicator hidden, as in shadcn's own date-time example) and `type="color"` below.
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

## Before you call it done

```sh
just check   # cargo fmt, clippy -D warnings, cargo test, frontend type-check
```

Project commands live in the `justfile` (`just` lists them).

## More

- Docs: <https://loco.rs/docs/>
- Framework agent guide: <https://loco.rs/AGENTS.md>
