# P603 — General-Ledger Period Reconciliation

## Goal
Provide a tenant-scoped, period-scoped general-ledger integrity scan with durable evidence.

## Implemented
- `POST /api/v1/finance/reconciliation/gl/run` validates an inclusive date range and scans journals for the authenticated organisation.
- Detects posted journals with no lines, posted journals with debit/credit mismatch at integer-paisa precision, and draft journals in the selected period.
- Scans account activity for inactive or non-postable accounts.
- Stores period totals, counts and findings in `p603_gl_reconciliation_runs`.
- Database trigger prevents UPDATE/DELETE of run evidence.
- `GET /api/v1/finance/reconciliation/gl/runs` and `GET /api/v1/finance/reconciliation/gl/runs/:runId` are tenant scoped.

## Important scope boundary
This phase is a GL integrity scan. It does not yet reconcile payment clearing, inventory, tax payable, supplier payable or cash/bank control accounts to their source subledgers. It does not create, repair, post, reverse or write off journals.

## Migration
`apps/api/src/db/277_p603_gl_reconciliation.sql`

## Verification
Run `npm run verify:p603`, `npm run check:syntax`, and `npm run verify:migrations`. Runtime PostgreSQL, API authorization, tenant isolation, performance and finance-owner acceptance must be executed separately.
