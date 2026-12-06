# P625 — Reproducible engineering and E2E testing foundation

**Version:** `0.625.0-dev`  
**Baseline:** P513–P624 cumulative `0.624.0-dev`  
**Scope:** engineering/test infrastructure only; no business workflow or database schema change.

## Delivered
- Added a P625 API integration contract suite using Supertest against the real Express `app` middleware/router stack: liveness/correlation/security headers, malformed JSON handling, structured 404 and fail-safe high-risk feature flags.
- Added reusable tenant, outlet and user fixture factories with unique IDs and explicit override support.
- Added test-environment preflight checks for root/workspace/lockfile version consistency, Vitest/Playwright configs, fixture presence and P625 API contract presence.
- Added a fail-closed disposable database preparation script. It refuses remote hosts and database names without a distinct `test` token before invoking migrations.
- Added `.env.test.example` with all high-risk features disabled.
- Added GitHub Actions CI definition with a dedicated PostgreSQL service, lockfile install, static checks, P624 matrix regression, disposable database migration preparation, P625 API test, semantic typecheck and production build.
- Added P625 engineering verifier and package scripts; bumped root/API/web package versions and lockfile metadata to `0.625.0-dev`.

## Not delivered / intentionally not claimed
- No full fixture suite for every domain (product, tax, supplier, stock, payment, accounting); only identity fixtures are added in this foundation slice. Domain fixture factories will be added alongside the phases that consume them.
- No complete authenticated multi-tenant API-to-PostgreSQL E2E suite yet.
- Existing Playwright suites/configs are retained, but no new end-to-end browser workflow was run in this environment.
- No database clean-install/upgrade was run. P625 does not claim the test database lifecycle is operationally verified.
- No external provider, printer, scanner, KDS, hardware, legal or finance acceptance.

## Safety
AI, offline sync, consumer discovery, live payments and live notifications remain disabled by default. The test database helper accepts loopback PostgreSQL only and requires a test-named database. P585 production release gates are unchanged and remain NOT_RUN; production remains NO-GO.

## Local execution commands

1. Copy `.env.test.example` to an untracked local test env file and set a unique loopback PostgreSQL database ending in `_test`.
2. Create that disposable database and ensure PostgreSQL is running.
3. Run `npm ci`.
4. Run `npm run check:test-env` and `npm run verify:p625`.
5. Run `npm run test:db:prepare` to validate the target and apply migrations.
6. Run `npm run test:api:p625`, then `npm run test:api` and `npm run test:web`.
7. Run `npm run typecheck` and `npm run build`.

Never point the test database URL at development, staging or production. The preparation script intentionally refuses remote hosts and database names without a test token.
