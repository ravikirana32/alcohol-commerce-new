# P623 — PostgreSQL-backed reconciliation comparison evidence acceptance tests

## Objective
Add opt-in PostgreSQL tests for the P614–P619 comparison evidence table and the P621 pagination query contract. P623 is test-only: it does not change runtime routes, schema, evidence records, reconciliation findings, or financial state.

## Test safety
- The test is skipped unless `P623_COMPARISON_EVIDENCE_TEST_DATABASE_URL` is supplied.
- When supplied, the URL must use loopback PostgreSQL (`localhost`, `127.0.0.1`, or `::1`) and a database name containing a `test` segment.
- Test rows are inserted inside explicit transactions and rolled back. No committed fixture rows are created.
- Tenant fixtures use two existing organisation IDs; the suite fails closed when fewer than two organisations exist.

## Coverage
- Required evidence columns and tenant/time and fingerprint indexes.
- Organisation-filtered list and count queries, page bounds and stable timestamp/UUID ordering.
- Organisation-scoped fingerprint uniqueness (same fingerprint rejected within one organisation but accepted in another).
- Append-only update/delete trigger enforcement.

## Run
From the repository root:

```bash
P623_COMPARISON_EVIDENCE_TEST_DATABASE_URL=postgresql://USER:PASSWORD@127.0.0.1:5432/acp_test npm run test:api:p623
```

The test database must already have migrations 287–289 applied. Use a disposable local test database, never production or shared staging.
