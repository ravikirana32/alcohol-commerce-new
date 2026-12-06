# P622 — Comparison evidence API integration test coverage

## Objective
Add focused HTTP-level regression coverage for the P621 Finance reconciliation comparison-evidence pagination endpoint. The phase closes a test-coverage gap without changing runtime business behaviour.

## Delivered
- Added `apps/api/test/p622ComparisonEvidencePaginationRoute.test.ts` using Vitest and Supertest against the actual `financeAutomationRouter`.
- Exercises `finance:view` denial before storage access.
- Exercises default pagination metadata, maximum limit/offset boundaries, invalid integer/range inputs, deterministic ordering and parameterized bounds.
- Asserts both list and count queries are organisation-scoped using the authenticated request context.
- Confirms empty-page/count behaviour and no cross-organisation row leakage in the mocked route contract.
- Added a static phase verifier and npm scripts for repeatable execution.

## Scope boundaries
No route behaviour, schema, migration, UI, finance record, evidence row or permission policy was changed. HTTP tests mock the database and authentication boundary; they are not a substitute for PostgreSQL-backed tenant isolation or live authentication/session tests.
