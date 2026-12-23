# ==========================================
# Stage 1: Build & Optimization with Cargo
# ==========================================
FROM rust:1.92-alpine AS builder

WORKDIR /app

RUN apk add --no-cache musl-dev

COPY Cargo.toml Cargo.lock ./
RUN mkdir src && echo "fn main() {}" > src/main.rs
RUN cargo build --release --locked

COPY src ./src
# COPY keeps the original mtime, so without touch Cargo can treat the dummy
# binary above as up to date and ship an empty main().
RUN touch src/main.rs && cargo build --release --locked

# ==========================================
# Stage 2: Distroless Scratch
# ==========================================
FROM scratch AS runner

WORKDIR /app

COPY --from=builder /app/target/release/settlement-engine-rust /app/settlement-engine

EXPOSE 8085

USER 1001:1001

ENTRYPOINT ["/app/settlement-engine"]
