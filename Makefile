.PHONY: help up down test lint build

help:
	@echo "NexusCore Enterprise Monorepo Task Runner"
	@echo "Usage:"
	@echo "  make up          - Start all backing services (PostgreSQL, Redis, Kafka, MongoDB, ES, Qdrant)"
	@echo "  make down        - Stop all backing services"
	@echo "  make test        - Run test suites across polyglot microservices & AI guardrails"
	@echo "  make lint        - Run static checks and builds (Node, Go, Python, Frontend)"
	@echo "  make build       - Validate and pull backing infrastructure services"

up:
	docker compose up -d

down:
	docker compose down

test:
	@echo "=== Testing Order Service (Go) ==="
	cd services/order-service && go test -race -v ./...
	@echo "=== Testing Identity Service (Node) ==="
	cd services/identity-service && npm test
	@echo "=== Testing Catalog Service (Python) ==="
	cd services/catalog-service && pytest -v
	@echo "=== Testing Payment Service (Java) ==="
	cd services/payment-service && mvn test -DskipTests=false
	@echo "=== Testing Settlement Engine (Rust) ==="
	cd services/settlement-engine-rust && cargo test --verbose
	@echo "=== Testing RAG Guardrails (Python) ==="
	PYTHONPATH=ml-ai/rag-concierge pytest -v ml-ai/rag-concierge/tests

lint:
	cd packages/shared-types-ts && npm run build
	cd services/notification-service && npm run build
	cd services/identity-service && npm run build
	cd services/order-service && go vet ./...
	cd services/catalog-service && python -m compileall src
	cd apps/storefront && npm run typecheck
	cd apps/vendor-portal && npm run build

build:
	docker compose config -q
	docker compose build
