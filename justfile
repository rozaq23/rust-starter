# Project commands. `just` lists them; `just <name>` runs one.
# Needs: Rust, Bun, just (https://just.systems).

set windows-shell := ["powershell.exe", "-NoLogo", "-NoProfile", "-Command"]

# List the commands
default:
    @just --list --unsorted

# First run: install frontend deps, build it, create the SQLite DB with demo data
setup: install build seed

# First frees the backend port (PORT in .env, default 5150) and 5173: whatever listens there is stopped.
# Backend + Vite with hot reload in one terminal → http://localhost:5173 (Ctrl+C stops both)
dev: free-ports _dev

[private]
[parallel]
_dev: dev-backend dev-frontend

# Stop whatever listens on the dev ports (PORT from .env or 5150, and Vite's 5173)
[windows]
free-ports:
    @$port = (Select-String -Path .env -Pattern '^PORT=(\d+)' -ErrorAction SilentlyContinue | Select-Object -First 1).Matches.Groups[1].Value; \
    if (-not $port) { $port = 5150 }; \
    foreach ($p in @([int]$port, 5173)) { \
      Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { \
        Write-Host "Port $p dipakai $((Get-Process -Id $_).ProcessName) (PID $_), dihentikan."; \
        Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue \
      } \
    }; \
    exit 0

# Stop whatever listens on the dev ports (PORT from .env or 5150, and Vite's 5173)
[unix]
free-ports:
    #!/usr/bin/env sh
    port=$(sed -n 's/^PORT=\([0-9]*\).*/\1/p' .env 2>/dev/null | head -n 1)
    for p in "${port:-5150}" 5173; do
      pids=$(lsof -ti "tcp:$p" -sTCP:LISTEN 2>/dev/null)
      [ -n "$pids" ] && echo "Port $p dipakai PID $pids, dihentikan." && kill $pids
    done
    true

[private]
dev-backend:
    cargo loco start

[private]
[working-directory: 'frontend']
dev-frontend:
    bun run dev

# Backend only, serving the built frontend → http://localhost:5150
start:
    cargo loco start

# Install frontend dependencies
[working-directory: 'frontend']
install:
    bun install

# Build the frontend into frontend/dist
[working-directory: 'frontend']
build:
    bun run build

# Reset the database to the demo users and roles (src/fixtures)
seed:
    cargo loco db seed --reset

# Apply pending migrations
migrate:
    cargo loco db migrate

# Create a user, e.g. `just user admin@example.com Admin s3cretpass super_admin`
user email name password role="employee":
    cargo loco task user:create "email:{{email}}" "name:{{name}}" "password:{{password}}" "role:{{role}}"

# List every API route
routes:
    cargo loco routes

# Backend tests (also regenerates frontend/src/bindings)
test:
    cargo test

# Format the Rust code
fmt:
    cargo fmt --all

# Frontend type-check
[working-directory: 'frontend']
typecheck:
    bun run typecheck

# Everything to run before committing (see AGENTS.md)
# Tests build into target/check, so this also works while `just dev` holds the binary.
check: fmt
    cargo clippy --all-targets -- -D warnings
    cargo test --target-dir target/check
    just typecheck

# Production-like stack: app + Postgres + Redis (needs Docker and a .env from .env.example)
up:
    docker compose up -d --build

# Stop the Docker stack
down:
    docker compose down
