FROM rust:1.99-slim-trixie AS builder

WORKDIR /usr/src/

RUN apt-get update && apt-get install -y curl ca-certificates

# Node.js LTS for building the frontend; pnpm comes from corepack (version pinned in frontend/package.json).
RUN curl -fsSL https://deb.nodesource.com/setup_24.x | bash - && \
    apt-get install -y nodejs && corepack enable

COPY . .

RUN cd frontend && pnpm install --frozen-lockfile && pnpm build
RUN cargo build --release

# Same Debian release as the builder, so the binary's glibc matches.
FROM debian:trixie-slim

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*

WORKDIR /usr/app

COPY --from=builder /usr/src/frontend/dist frontend/dist
COPY --from=builder /usr/src/config config
COPY --from=builder /usr/src/target/release/starter-cli starter-cli

ENV LOCO_ENV=production
EXPOSE 5150

ENTRYPOINT ["/usr/app/starter-cli"]
CMD ["start"]
