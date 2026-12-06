# P643 Status — Full Local Demo Dataset and Role-wise Test Pack

- Version: `0.643.0-dev`
- Baseline: P513–P642 cumulative `0.642.0-dev`
- Status: source implementation and documentation delivered; runtime seeding/reset not executed in this environment.

## Delivered
- Expanded the existing `db:seed:demo` mechanism from role-only provisioning to a representative, multi-tenant demo dataset.
- Added migration `303_p643_demo_seed_registry.sql` to register fixture ownership for safe scoped reset.
- Added optional startup seeding: `DEMO_SEED_ON_START=false` by default. When enabled, `scripts/start.sh` seeds after migrations and health checks.
- Added `scripts/demo-data.sh seed|status|reset` and `db:seed:demo:reset`.
- Startup/manual seed generates a local-only `.demo-credentials.txt` with all 13 role emails and the shared chosen/generated password; file is git-ignored and chmod 600.
- Seed is idempotent on startup: if registered fixture rows already exist, it preserves fixture data and refreshes local demo account password hashes rather than wiping the user's test changes.
- Reset deletes only rows registered by the seeder, in FK dependency order, revokes demo sessions and disables demo accounts. It aborts safely on FK errors; it never drops the PostgreSQL volume.
- Added one guide per role under `docs/demo-testing/roles/` and an index/data-coverage guide.
- Updated the [local runbook](../../RUNBOOK.md) with startup toggle, manual seed, status, reset, credential and safety instructions.

## Representative seeded domains
- Three organisations: retail/bar operator, brand and distributor.
- Two outlets: retail and bar.
- 13 role identities, organisation memberships and outlet grants.
- Six fictional retail products plus one distributor B2B SKU, two categories, outlet prices, supplier, purchase order, stock balances/movements, batch/expiry, stocktake/count and draft inter-outlet transfer.
- One completed local retail sale/cash tender plus a pending return request; draft promotion and preview/report metadata.
- Three bar service tables, one open demo bar tab with mocktail line.
- One open retail shift and one closed bar shift.
- Two CRM customers and empty loyalty accounts (consent must be captured interactively before loyalty earning/redemption).
- Brand/distributor profiles, active trade relationships, draft campaign/scheme, assignment, trade catalogue, submitted trade order and distributor order.
- Supplier invoice, demo expense, draft supplier payment, sample chart of accounts, open accounting period and accounting mapping (no journal posted).
- Pending POS device, offline diagnostic batch/event/cursor and pending CONFIG_REFRESH command.

## Intentional safety boundaries
- No outlet licence records or legal approvals are fabricated.
- Brand/distributor verification remains PENDING; campaign and scheme remain DRAFT.
- POS device trust remains PENDING; offline event remains REVIEW_REQUIRED.
- No consent is pre-granted; capture it through the CRM UI to test the evidence lifecycle.
- No provider payments, live notifications, posted GL journals, statutory tax certification, real dispatch or offline financial posting are seeded.
- HSN/tax values and all products/people/addresses are fictional placeholders.

## Verification
- P643 static verifier: 24/24 passed.
- Shell syntax (`bash -n`): passed for `start.sh`, `demo-data.sh`, and credential writer.
- TypeScript transpile syntax: recorded separately in verification logs.
- Docker/PostgreSQL runtime: NOT RUN; Docker is not installed in the build environment. Migration 303, seed execution, role login and reset must be run on the user's Mac Docker environment.

## Open gaps
See `P643-DELIVERY-REPORT.md` and `MASTER-OPEN-GAPS-REGISTER.md` for DEMO-643-01 through DEMO-643-12.
