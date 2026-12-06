# P632 Implementation — Procurement, Suppliers, GRN and Accounts Payable

**Version:** 0.632.0-dev  
**Baseline:** P513–P631 cumulative v0.631.0-dev

## Delivered

### Supplier payment subledger
- Migration `294_p632_supplier_payments_ap.sql` creates tenant-scoped supplier payment headers, invoice allocation rows and audit events.
- Payment draft creation validates supplier/outlet scope, integer-cent amounts, unique invoice allocations and allocation total not exceeding payment amount.
- `Idempotency-Key` plus SHA-256 request fingerprint prevents duplicate creation and rejects key reuse with a different payload.
- Payment approval requires `procurement:approve`, and creator cannot approve their own payment.
- Posting requires APPROVED status and checks invoice outstanding balances under row locks. Payment posting is replay-safe.
- Posted unallocated amounts are retained as supplier advances and can later be allocated to an OPEN/PART_PAID invoice of the same supplier, with outstanding/advance balance guards.
- Invoice statuses are updated to PART_PAID or PAID after allocation posting.

### Accounts payable ageing
- `GET /procurement/accounts-payable/ageing` reports supplier-level current, 1–30, 31–60, 61–90, 90+ and disputed balances.
- Due date falls back to invoice date plus supplier payment terms.
- Response identifies the source as supplier invoice subledger and states GL reconciliation is not complete.

### Web workspace
- Procurement workspace now includes supplier payment registration, maker-checker approval, internal subledger posting, advance allocation and AP ageing.
- The UI explicitly states no bank/payment provider is contacted and no GL journal is posted.

## Safety and accounting boundaries
- No payment provider/bank dispatch is invoked.
- No general-ledger journal is created.
- Supplier return physical stock posting is not treated as an accounting credit note.
- Disputed invoices are excluded from ordinary payment allocations and shown separately in AP ageing.
- Credit/debit notes, GL recognition/settlement journals, bank/cash clearing and period-close integration remain P634/follow-on work.

## Files
- `apps/api/src/db/294_p632_supplier_payments_ap.sql`
- `apps/api/src/routes/procurement.ts`
- `apps/api/src/services/supplierPayables.ts`
- `apps/api/src/services/supplierPayables.test.ts`
- `apps/api/test/p632SupplierPayablesRouteBoundary.test.ts`
- `apps/web/src/components/ProcurementWorkspace.tsx`
- `tests/frontend/p632-procurement-payables.spec.ts`
- `scripts/verify-p632-procurement-payables.mjs`

## Verification boundary
Static verifier, TypeScript syntax scan and migration static verifier results are in `P632-TEST-PLAN.md`. Runtime Vitest/PostgreSQL/Playwright/typecheck/build must be run on a provisioned environment; test source presence is not runtime proof.

### Immutability controls
- Posted supplier payment headers cannot be updated or deleted by database operations.
- Supplier payment allocations are append-only; later advance application creates a new allocation row.
- Supplier payment audit events are append-only.
