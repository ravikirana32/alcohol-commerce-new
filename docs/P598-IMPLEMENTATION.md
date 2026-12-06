# P598 — Baseline Stabilisation and Test Foundation

**Version:** `0.598.0-dev`  
**Baseline:** user-provided `alcohol-commerce.zip` containing P586–P597 source and historical documentation.  
**Status:** source changes and static checks completed; runtime acceptance pending.

## 1. Baseline findings

- The repository contained implementation migrations 260–272 for P586–P597.
- The root, API and web package versions were `0.585.0-dev`, `VERSION` was `0.571.0-dev`, and generated API/web version constants were `0.583.0-dev`.
- `docs/CURRENT-PHASE.md` still described P525.
- Docker Compose interpolated `POSTGRES_PASSWORD` into a PostgreSQL URL for both the migration and API services. Password punctuation could be interpreted as URL syntax.
- The migration runner logged applied/skipped files, but failure diagnostics did not reliably identify the active migration and PostgreSQL diagnostic fields.
- API and browser tests existed for selected areas, but there was no P598 API contract suite or session-expiry/RBAC browser suite, nor one root command for the full API+web test set.
- The user's previously observed `migrate` exit code 1 had no SQL error log attached. The precise failing migration is therefore still unknown; P598 must not claim that particular failure is fixed without a rerun.

## 2. Changes delivered

### Version alignment

- `VERSION`, root/API/web `package.json`, package-lock root/workspace metadata and generated API/web constants are aligned to `0.598.0-dev`.

### PostgreSQL connection configuration

- `apps/api/src/db/pool.ts` accepts either `DATABASE_URL` or discrete `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD` values.
- Docker Compose now uses discrete PG variables for the one-shot migration service and API service. Both connect to `postgres:5432` over the private Compose network.
- This avoids encoding local passwords into a URI. The Compose database is still not published to a host port.

### Migration runner diagnostics and serialisation

- A PostgreSQL advisory lock prevents two migration runner instances from applying the same migration concurrently.
- Startup logs the migration directory and discovered migration count.
- Each applied migration is logged by filename.
- A failure logs the active migration filename and available PostgreSQL message, SQLSTATE, detail, hint, position, constraint, table and column metadata.
- Existing applied migrations remain immutable; checksum mismatch continues to fail closed.

### API test cases

Added `apps/api/test/p598PlatformContract.test.ts`:

1. Root service identity and exact application version.
2. Safety-sensitive feature flags default to disabled.
3. Liveness endpoint does not depend on a database query.
4. Generated request correlation ID.
5. Preservation of a valid caller correlation ID.
6. Rejection of malformed correlation IDs.
7. Stable 404 response contract for unknown API routes.
8. Safe malformed-JSON response contract.
9. Baseline Helmet security headers.

Added `apps/api/test/environmentConfig.test.ts`:

1. DATABASE_URL accepted.
2. Discrete PG variables accepted, including punctuation in password values.
3. Incomplete PG configuration rejected.
4. Missing/weak JWT secret rejected.

The existing API suites remain in place for authentication/permissions, tenant boundaries, stock idempotency, tax, Razorpay signature verification, bar checkout math/integrity, recipe rules, and guarded PostgreSQL bar-tab workflows.

### Web test cases

Added `tests/frontend/p598-session-and-access.spec.ts`:

1. Expired stored session is removed and the login screen is restored.
2. Cashier navigation exposes permitted retail operations and hides finance/organisation administration.
3. Platform administrator can log in and sign out; the access token is cleared.

Existing browser suites remain in place for login, bar tabs/KOT, inventory, menu/recipes, reconciliation and procurement. Those existing workflow tests use mocked API responses; they are not a live browser-to-PostgreSQL acceptance suite.

### Commands

- `npm run test:api`
- `npm run test:web`
- `npm run test:api:db` (guarded local disposable PostgreSQL integration database)
- `npm run test:all`
- `npm run verify:p598`

## 3. Verification performed in this build environment

| Check | Result |
|---|---|
| P598 static baseline verifier | 7/7 passed |
| TypeScript syntax transpilation | 297 files, 0 syntax diagnostics |
| Migration static verification | 272 ordered SQL files passed |
| Migration preflight | Passed; reviewed duplicate prefixes 150, 151, 176, 223 reported |
| Docker Compose YAML parse via PyYAML | 5 services parsed; PG variables verified |
| ZIP integrity | To be recorded in release manifest |
| npm install / semantic typecheck / Vitest / Playwright | Not run; dependency installation did not complete in this environment |
| Docker image build / PostgreSQL migration execution | Not run; Docker CLI is unavailable in this build environment |

## 4. Outstanding P598 acceptance

- Run `npm ci` successfully on a network-enabled Mac or CI runner.
- Run API unit/contract tests and browser tests.
- Run API/web semantic typecheck and production builds.
- Run clean PostgreSQL migration install and supported upgrade path.
- Reproduce the user's migration failure with `docker compose logs --no-color --tail=300 migrate`; use the new filename and SQLSTATE diagnostics to fix the exact SQL defect if one remains.
- Start all five Compose services and confirm API readiness and web health.
- Run the guarded P586/P586–P597 database suites against a disposable local test database.
- Preserve the later P611 combined browser/API/PostgreSQL acceptance gate.

## 5. Safety boundary

This is a local development baseline. Live payment capture, outbound provider dispatch, offline alcohol financial posting and AI features remain disabled. P598 does not grant legal, tax, payment-provider, security or production approval.
