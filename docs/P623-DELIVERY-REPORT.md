# P623 Delivery Report

## Phase and baseline
- Phase: P623 — PostgreSQL-backed comparison evidence acceptance tests
- Baseline: P513–P622 cumulative v0.622.0-dev
- Delivered version: v0.623.0-dev

## Delivered
- Added `apps/api/test/p623ComparisonEvidencePostgres.database.test.ts` as an opt-in real PostgreSQL test suite.
- Added fail-closed database URL validation: only loopback PostgreSQL hosts and a database name containing a `test` segment are accepted.
- Added checks for required P614/P619 columns and supporting tenant/time and fingerprint indexes.
- Added two-organisation tenant-isolation checks for list and count queries, plus deterministic `compared_at DESC, id DESC` pagination.
- Added per-organisation comparison fingerprint uniqueness checks and append-only UPDATE/DELETE trigger checks.
- Fixtures are inserted inside explicit transactions and rolled back. At least two existing organisations are required; otherwise the suite fails with a clear setup error.
- Added P623 static contract verifier and root/API npm scripts; updated phase docs, root gap register, future-fix roadmap, current phase, version and cumulative manifest.
- No production route/UI behaviour, database migration, finance record, reconciliation finding or provider/payment state was changed.

## Executed verification
| Check | Result |
|---|---:|
| P623 static contract verifier | 10/10 passed |
| P622 API test contract verifier | 10/10 passed |
| P621 pagination verifier | 12/12 passed |
| P620 review workspace verifier | 10/10 passed |
| P619 replay/integrity verifier | 12/12 passed |
| P619 static integration verifier | 11/11 passed |
| TypeScript syntax transpilation | 316 files, 0 diagnostics |
| Migration ordering/static verifier | 289 ordered SQL files passed |
| ZIP archive integrity | Verified for both deliverables |

## Not run / open acceptance
- P623 Vitest/PostgreSQL suite: NOT RUN; no `P623_COMPARISON_EVIDENCE_TEST_DATABASE_URL` was configured and `node_modules` is absent.
- P622 Vitest/Supertest route suite: NOT RUN for the same missing dependency condition.
- Authenticated HTTP-to-PostgreSQL tests with real JWT/session middleware and two-organisation roles: NOT RUN.
- Concurrent insert/page-drift acceptance, browser E2E, accessibility, semantic TypeScript typecheck, production build and Finance UAT: NOT RUN.

Static source checks do not prove PostgreSQL runtime behaviour or authenticated tenant isolation.

## Safety and release status
The new tests are opt-in and guarded against non-local or non-test database URLs. They use rollback-only fixtures and do not change production behaviour. Comparison evidence remains audit evidence only; it does not approve, resolve, waive or close reconciliation exceptions and does not post financial entries.

**Production status: NO-GO.**
