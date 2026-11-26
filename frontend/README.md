# Frontend — Admin Panel

SPA React untuk backend Loco di root repo. Saat production, Loco menyajikan hasil build
(`frontend/dist`); saat development, Vite mem-proxy `/api` ke Loco.

| | |
|---|---|
| Runtime & package manager | [Bun](https://bun.sh) (`bun.lock`) |
| Build | Vite + TypeScript |
| Routing | TanStack Router (berbasis file, `src/routes/`) |
| Data | TanStack Query lewat `$api` (`openapi-react-query`), tipe di `src/lib/api-types.ts` |
| Tabel | TanStack Table (`src/components/data-table/`) |
| UI | Tailwind CSS 4 + shadcn/ui (`src/components/ui/`) |

## Perintah

```sh
bun install          # pasang dependency
bun run dev          # http://localhost:5173 (backend harus jalan: `cargo loco start`)
bun run build        # type-check + build ke dist/
bun run typecheck    # type-check saja
bunx shadcn@latest add <komponen>
```

## Struktur

```
src/
├── routes/            # halaman; index.tsx = login, _app/ = butuh login
├── modules/core/      # fitur: login, dashboard, account, iam (users/roles), search
├── components/        # layout, data-table, ui (shadcn)
├── lib/               # api-client (refresh token otomatis), api-types, auth, rbac
├── bindings/          # tipe dari backend (ts-rs, `cargo test`) — jangan diedit
└── routeTree.gen.ts   # digenerate plugin router — jangan diedit
```

## Menambah endpoint

1. Buat endpoint di backend (`src/controllers/`) dan view-nya (`src/views/`).
2. Jalankan `cargo test` agar tipe response tergenerate ke `src/bindings/`.
3. Tambahkan path-nya di `src/lib/api-types.ts`, lalu pakai `$api.useQuery(...)`.
