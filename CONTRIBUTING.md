# Contributing to NexusCore Enterprise

Thank you for your interest in contributing to NexusCore Enterprise! We welcome contributions from developers of all skill levels.

## How to Contribute

### 1. Fork the Repository
- Click the **Fork** button at the top right of the repository page to create your own copy of the repository.
- Clone your forked repository to your local machine:
  ```bash
  git clone https://github.com/YOUR_USERNAME/nexuscore-enterprise.git
  cd nexuscore-enterprise
  ```

### 2. Pick Something to Work On
You only need the toolchain of the part you change. The "Not there yet" column in the
[README](README.md#what-works-today) is the roadmap. Good places to start:

| Area | Language | Task |
|---|---|---|
| Notifications | TypeScript | Add the first tests for the WebSocket broadcast |
| Settlement | Rust | Add an endpoint that verifies the whole hash chain |
| AI concierge | Python | Load the documents from files instead of the source code |
| Storefront | TypeScript | Load the products from the catalog service |
| Smart contract | Solidity | Add automated tests |
| Mobile app | TypeScript | Make the Expo app start |
| Orders | Go | Replace the simulated stock step with a call to the catalog service |

For anything larger, please open an issue first so that we can agree on the approach.

### 3. Set Up and Test
Start the databases with `make up`, then use the commands of the part you change:

| Part | Test command |
|---|---|
| `services/identity-service` | `npm ci && npx prisma generate && npm run lint && npm test` |
| `services/order-service` | `go vet ./... && go test -race ./...` |
| `services/catalog-service` | `pip install -e ".[dev]" && pytest` |
| `services/payment-service` | `mvn test` |
| `services/settlement-engine-rust` | `cargo test` |
| `services/notification-service` | `npm ci && npm run build` |
| `ml-ai/rag-concierge` | `pip install -e ".[dev]" && pytest` |
| `apps/storefront` | `npm ci && npm run typecheck && npm run build` |
| `tests/e2e-playwright` | Build the storefront, then `npm ci && npx playwright install chromium && npx playwright test --project=chromium` |

Integration tests are skipped unless `RUN_INTEGRATION_TESTS=1` is set. CI always runs them.

### 4. Submitting a Pull Request (PR)
- Create a new branch for your feature or bug fix:
  ```bash
  git checkout -b feature/your-feature-name
  ```
- Commit your changes with a clear commit message, and add a test for every bug fix.
- Never commit secrets. Use `.env` files, which git ignores.
- If a feature is simulated or incomplete, say so in the README table.
- Push your branch to your forked repository:
  ```bash
  git push origin feature/your-feature-name
  ```
- Open a Pull Request against the `main` branch of `mzb000/nexuscore-enterprise`.
- Fill out the Pull Request template with all relevant details.

Thank you for helping make NexusCore Enterprise better!
