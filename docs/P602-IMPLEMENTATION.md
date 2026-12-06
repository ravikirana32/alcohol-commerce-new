# P602 — Source-to-Journal Reconciliation

## Goal
Provide a durable, tenant-scoped audit of registered automated source postings against their finance journals.

## Implemented
- Reconciliation run scans `p536_source_postings` rows with `status='POSTED'`.
- Detects missing journal link, journal not in POSTED state and unbalanced debit/credit totals.
- Uses integer-paisa comparison for balance equality.
- Persists run summary and full findings in `p602_reconciliation_runs`.
- Run evidence is append-only at database level.
- APIs: `POST /api/v1/finance/reconciliation/source-journals/run`, `GET /api/v1/finance/reconciliation/source-journals/runs`, `GET /api/v1/finance/reconciliation/source-journals/runs/:runId`.
- APIs are guarded by `finance:manage` or `finance:view` and tenant-scoped.

## Scope limitation
This is registry-to-journal reconciliation, not end-to-end source-system completeness. It cannot identify a sale/refund/GRN that was never recorded in `p536_source_postings`. No journal is created, repaired, or posted by this phase.

## Migration
`apps/api/src/db/276_p602_source_journal_reconciliation.sql`

## Validation
Run `npm run verify:p602`, `npm run check:syntax`, and `npm run verify:migrations`. Vitest, PostgreSQL, API auth/tenant tests and browser acceptance remain pending unless run against a configured environment.
