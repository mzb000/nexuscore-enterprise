# NexusCore Enterprise

[![Polyglot CI Matrix](https://github.com/mzb000/nexuscore-enterprise/actions/workflows/ci-backend-matrix.yml/badge.svg)](https://github.com/mzb000/nexuscore-enterprise/actions/workflows/ci-backend-matrix.yml)
[![Security scan](https://github.com/mzb000/nexuscore-enterprise/actions/workflows/security-sast-scan.yml/badge.svg)](https://github.com/mzb000/nexuscore-enterprise/actions/workflows/security-sast-scan.yml)
[![MLOps pipeline](https://github.com/mzb000/nexuscore-enterprise/actions/workflows/mlops-pipeline.yml/badge.svg)](https://github.com/mzb000/nexuscore-enterprise/actions/workflows/mlops-pipeline.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A learning and reference monorepo that builds the parts of an e-commerce backend in the language that
suits each part: **Go, Rust, Java, Python and TypeScript**, with CI that builds and tests them.

> **Status: work in progress, not production ready.** The services run and are tested one by one, but
> they are not yet connected into a full checkout. The table below says exactly what works, what is
> simulated and what is only configuration. Help closing those gaps is very welcome: see
> [CONTRIBUTING.md](CONTRIBUTING.md).

## What works today

| Part | Stack | Working | Not there yet |
|---|---|---|---|
| [Identity](services/identity-service) | NestJS, Prisma, PostgreSQL, Redis | Register, login, RS256 access tokens, refresh rotation with reuse detection, 15-minute lockout, logout blacklist | Email verification; a real authorization-code flow (the PKCE verifier and challenge arrive in one request, so they add no protection yet) |
| [Orders](services/order-service) | Go, pgx, Redis Redlock, Kafka | Order state machine, saga with compensation, idempotency, worker pool, Kafka events | **No public order API yet** (the gRPC server exposes only reflection); the stock and payment steps are simulated |
| [Catalog](services/catalog-service) | FastAPI, MongoDB, Elasticsearch, Strawberry | Create, list and get products, full-text search, GraphQL queries | Stock reservation, authentication |
| [Payments](services/payment-service) | Java 21, Spring Boot 3.5, Resilience4j | Authorize and read payments, AES-256-GCM token encryption, idempotency, circuit breaker | A real payment provider (the gateway call is simulated), refunds |
| [Settlement](services/settlement-engine-rust) | Rust, Axum, Tokio | SHA-256 hash-chained ledger over REST | Persistence: the ledger lives in memory |
| [Notifications](services/notification-service) | Node.js, Fastify, `ws` | Sends Kafka order events and Redis messages to WebSocket clients | Per-user channels, authentication, tests |
| [AI concierge](ml-ai/rag-concierge) | LangGraph, sentence-transformers | Injection rules, intent routing, vector search over sample documents, secret redaction | An LLM, Qdrant, live order lookup |
| [Storefront](apps/storefront) | Next.js 15, React 19, Zustand | Product page, cart counter, concierge panel, browser tests | Uses sample data; not connected to the APIs |
| [Vendor portal](apps/vendor-portal) | Vue 3, Vite | Static dashboard | Uses sample data |
| [Mobile](apps/mobile-expo) | Expo | Source code only | Missing dependencies and assets, so it does not start yet |
| [ML scripts](ml-ai) | Polars, scikit-learn, SciPy, PyTorch | Feature ETL, fraud classifier and drift report on **synthetic** data, run in CI | Real data, model serving; visual search (ResNet-18) is not tested |
| [Smart contract](contracts/smart-contracts) | Solidity 0.8.28 | Item registry, custody transfer, warranty | Automated tests, deployment scripts |

**Configuration only.** These files are examples and have not been deployed or tested in CI:
[Kubernetes](deploy/k8s) (identity service only), [Terraform](deploy/terraform) (VPC, private subnets and
an EKS control plane), [Ansible](deploy/ansible), [ArgoCD](deploy/argocd), [monitoring](deploy/monitoring),
[k6 load test](tests/load-k6) and [Chaos Mesh](tests/chaos).

## Architecture

Solid lines exist in code today. Dotted lines are planned.

```mermaid
flowchart LR
    subgraph Clients
        Web["Storefront<br/>Next.js"]
        Vendor["Vendor portal<br/>Vue"]
    end
    Gateway["Kong gateway"]
    subgraph Services
        Identity["Identity<br/>NestJS"]
        Orders["Orders<br/>Go"]
        Catalog["Catalog<br/>FastAPI"]
        Payments["Payments<br/>Spring Boot"]
        Notify["Notifications<br/>Node.js"]
        Settlement["Settlement<br/>Rust"]
        RAG["AI concierge<br/>LangGraph"]
    end
    PG[(PostgreSQL)]
    Redis[(Redis)]
    Mongo[(MongoDB)]
    ES[(Elasticsearch)]
    Kafka{{Kafka}}

    Web -.-> Gateway
    Vendor -.-> Gateway
    Web -.-> RAG
    Gateway --> Identity
    Gateway --> Catalog
    Gateway --> Payments
    Gateway -.-> Orders
    Identity --> PG
    Identity --> Redis
    Orders --> PG
    Orders --> Redis
    Orders --> Kafka
    Orders -.-> Catalog
    Orders -.-> Payments
    Payments --> PG
    Payments -.-> Settlement
    Catalog --> Mongo
    Catalog --> ES
    Kafka --> Notify
    Redis --> Notify
```

## Quickstart

You need Docker with Compose v2 plus the toolchain of the service you want to run: Node.js 22, Go 1.26,
Python 3.12, JDK 21 or Rust 1.92.

```bash
git clone https://github.com/mzb000/nexuscore-enterprise.git
cd nexuscore-enterprise
make up        # PostgreSQL, Redis, Kafka, MongoDB, Elasticsearch and Qdrant
```

Services run on their own, so start only the one you need. Each command starts from the repository root.

| Service | Port | Command |
|---|---|---|
| Identity | 4001 | `cd services/identity-service && npm ci && cp .env.example .env && npx prisma generate && npx prisma migrate deploy && npm run start:dev` |
| Orders | 50051 | `cd services/order-service && go run ./cmd/server` |
| Catalog | 8000 | `cd services/catalog-service && pip install -e . && uvicorn src.main:app --port 8000` |
| Payments | 8082 | `cd services/payment-service && export AES_256_SECRET_KEY=$(openssl rand -hex 32) && mvn spring-boot:run` |
| Settlement | 8085 | `cd services/settlement-engine-rust && cargo run` |
| Notifications | 4002 | `cd services/notification-service && npm ci && npm run dev` |
| AI concierge | 8001 | `cd ml-ai/rag-concierge && pip install -e . && uvicorn src.main:app --port 8001` |
| Storefront | 3000 | `cd apps/storefront && npm ci && npm run dev` |
| Vendor portal | 3001 | `cd apps/vendor-portal && npm ci && npm run dev` |

Keep the payment key: stored tokens can only be decrypted with the key that encrypted them.

## API

| Service | Endpoint | Description |
|---|---|---|
| Identity | `POST /api/v1/auth/register` | Create an account |
| Identity | `POST /api/v1/auth/login` | Get an access and a refresh token |
| Identity | `POST /api/v1/auth/refresh` | Rotate the refresh token |
| Identity | `POST /api/v1/auth/logout` | End the session |
| Catalog | `POST /api/v1/products` | Create a product and index it |
| Catalog | `GET /api/v1/products`, `GET /api/v1/products/{id}` | List and read products |
| Catalog | `GET /api/v1/products/search` | Full-text search |
| Catalog | `POST /graphql` | Product queries |
| Payments | `POST /api/v1/payments/authorize` | Authorize a payment |
| Payments | `GET /api/v1/payments/{id}` | Read a payment |
| Settlement | `POST /api/v1/settlements`, `GET /api/v1/settlements` | Append to and list the ledger |
| Notifications | `ws://localhost:4002/ws` | Live event stream |
| AI concierge | `POST /v1/chat/completions` | Ask a question (templated answers, no LLM) |
| AI concierge | `POST /v1/vector/search` | Search the sample documents |

Only the identity logout endpoint checks a token. **Do not expose these services to the internet as they are.**

## Tests

```bash
make test      # unit tests of the backend services and the AI concierge
```

Integration tests need the databases from `make up` and `RUN_INTEGRATION_TESTS=1`. On every pull request,
GitHub Actions runs:

- unit tests for every backend service except notifications, which is only built
- integration tests with real PostgreSQL, Redis, Kafka, MongoDB and Elasticsearch
- a Docker build of every service, plus the storefront browser tests (Playwright)
- Semgrep and Trivy security scans

## Repository layout

```
apps/         storefront (Next.js), vendor-portal (Vue), mobile-expo
services/     identity, order, catalog, payment, settlement, notification, api-gateway
ml-ai/        rag-concierge, pipelines, models, monitoring
packages/     contracts-proto (protobuf), shared-types-ts (Zod)
contracts/    Solidity smart contract
deploy/       docker-compose, k8s, terraform, ansible, argocd, monitoring
tests/        e2e-playwright, load-k6, chaos
```

## Contributing

Pull requests of any size are welcome, and you only need the toolchain of the part you change.
[CONTRIBUTING.md](CONTRIBUTING.md) lists good places to start. Please report vulnerabilities privately as
described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
