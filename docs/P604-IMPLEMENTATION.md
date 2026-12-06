# P604 — Settlement Subledger-to-GL Reconciliation

## Goal
Compare provider settlement batch amounts with the corresponding registered accounting posting and mapped general-ledger journal.

## Implemented
- `POST /api/v1/finance/reconciliation/settlements/run` accepts an inclusive period range.
- Scans organisation-scoped `p535_settlement_batches` using payout date or import date.
- Joins `p536_source_postings` on organisation, `source_type='SETTLEMENT'` and `source_id=batch.id`.
- Compares settlement net payout to mapped debit account, fee to mapped fee account and gross to mapped credit account using integer paise.
- Flags missing mapping/source posting/journal, non-posted journal and gross/fee/net mismatch.
- Persists run totals and findings in append-only `p604_settlement_reconciliation_runs`.
- Adds tenant-scoped finance-view history and detail endpoints.
- Reconciliation is read-only; no journal mutation, write-off or provider dispatch.

## Accounting assumption requiring owner approval
The comparison follows the existing automated settlement posting convention: debit net payout, debit provider fee, credit gross settlement clearing. Finance/CA must approve this mapping convention and each organisation's configured account IDs before operational use.

## Scope limitation
Only provider settlement batches are reconciled in P604. Inventory, tax payable, supplier payable and cash/bank subledgers remain open. Multi-currency grouping, partial settlement items and chargeback/refund adjustments need further acceptance.

## Migration
`apps/api/src/db/278_p604_settlement_subledger_reconciliation.sql`

## Verification
Run `npm run verify:p604`, `npm run check:syntax`, `npm run verify:migrations`, Vitest and configured PostgreSQL/API/UAT suites.
