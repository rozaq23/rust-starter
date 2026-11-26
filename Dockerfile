# 1) Frontend: built with bun (lockfile: frontend/bun.lock).
FROM oven/bun:1 AS frontend

WORKDIR /usr/src/frontend

COPY frontend/package.json frontend/bun.lock ./
RUN bun install --frozen-lockfile
COPY frontend/ ./
RUN bun run build

# 2) Backend.
FROM rust:1.99-slim-trixie AS builder

WORKDIR /usr/src/

COPY . .
RUN cargo build --release

# Same Debian release as the builder, so the binary's glibc matches.
FROM debian:trixie-slim

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*

WORKDIR /usr/app

COPY --from=frontend /usr/src/frontend/dist frontend/dist
COPY --from=builder /usr/src/config config
COPY --from=builder /usr/src/target/release/starter-cli starter-cli

ENV LOCO_ENV=production
EXPOSE 5150

ENTRYPOINT ["/usr/app/starter-cli"]
# Web server + background job worker (Redis queue) in one process.
# To scale them apart, run another container with `start --worker`.
CMD ["start", "--server-and-worker"]
