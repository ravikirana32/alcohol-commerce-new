# P600 — Payment Reconciliation Controls and Chargeback Lifecycle

## Objective
Harden bank-to-provider settlement reconciliation and chargeback handling using exact amount/currency matching, retryable variance handling, append-only evidence, and explicit case transitions.

## Existing baseline retained
P535 settlement batches/items and tender allocations, P577 bank statement lines and chargeback cases, P599 verified webhook inbox, and existing retail/bar refund workflows are preserved.

## Implemented
### Bank settlement reconciliation
- A bank statement line can be matched only while UNMATCHED or VARIANCE.
- A settlement batch must already be MATCHED by provider transaction reconciliation before bank confirmation.
- Bank amount and settlement net amount are compared in integer paise (exact cents) and currency must match.
- A mismatch is recorded as VARIANCE but does not claim or permanently link the settlement batch.
- A variance line can be retried against another eligible settlement batch.
- A settlement batch already linked to another bank statement line is rejected.
- Every attempt is stored in `p600_bank_reconciliation_attempts` with amount, currency, variance, result and actor evidence.
- Successful match transitions the settlement batch to BANK_CONFIRMED.
- Match attempts are append-only and queryable through a tenant-scoped API.

### Chargeback lifecycle
- Chargeback creation records an OPEN lifecycle event.
- Allowed transitions: OPEN -> EVIDENCE_SUBMITTED or CLOSED; EVIDENCE_SUBMITTED -> WON, LOST or CLOSED.
- WON, LOST and CLOSED are terminal.
- Evidence reference is mandatory for EVIDENCE_SUBMITTED, WON and LOST.
- Every transition is appended to `p600_chargeback_events`.
- Chargeback history is queryable within the organisation boundary.
- Event history is protected against UPDATE and DELETE.

## Database
Migration: `274_p600_payment_reconciliation_controls.sql`

Adds:
- variance and match evidence columns to `p577_bank_statement_lines`;
- `p600_bank_reconciliation_attempts`;
- `p600_chargeback_events`;
- append-only triggers for both evidence tables.

## API changes
- Strengthened `POST /api/v1/finance/bank-statement-lines/:lineId/match`.
- Added `GET /api/v1/finance/bank-statement-lines/:lineId/match-attempts`.
- Strengthened `POST /api/v1/finance/chargebacks`.
- Strengthened `POST /api/v1/finance/chargebacks/:caseId/status`.
- Added `GET /api/v1/finance/chargebacks/:caseId/events`.

## Safety boundaries
- P600 does not initiate provider refunds or chargeback representment submissions.
- P600 does not automatically post chargeback loss/win journals.
- P600 does not mark provider payments captured.
- Financial journal posting remains subject to the existing approved accounting workflow.
- Provider sandbox and bank statement certification are separate acceptance activities.

## Remaining
- Run migration 274 on clean and upgrade databases.
- Execute API unit and guarded PostgreSQL tests.
- Execute browser finance workflows where a finance UI is available.
- Verify all route permissions and cross-tenant negative cases in live PostgreSQL.
- Validate exact settlement reconciliation against real provider/bank sample files.
- Finance owner approval for chargeback and bank variance handling.
