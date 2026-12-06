# P607 — Supplier Payable and GRN-to-AP Reconciliation

## Scope
Adds a read-only, append-only AP reconciliation for supplier invoices with invoice date on or before an as-of date. It compares OPEN and DISPUTED invoice gross amounts to the mapped PURCHASE credit account's posted GL balance, checks PURCHASE source-posting/journal evidence, and verifies posted GRN plus MATCHED three-way-match evidence.

## APIs
- POST `/api/v1/finance/reconciliation/payables/run` — `finance:manage`, body `{ "asOfDate": "YYYY-MM-DD" }`
- GET `/api/v1/finance/reconciliation/payables/runs` — `finance:view`
- GET `/api/v1/finance/reconciliation/payables/runs/:runId` — `finance:view`

## Safety
No supplier payment, AP adjustment, inventory movement, invoice state change, credit note, or journal mutation is performed. Run evidence is append-only and organisation-scoped.

## Explicit limitations
- PART_PAID invoices are excluded from the open subledger total and reported as unsupported because a complete supplier-payment allocation subledger was not found in the inspected schema.
- PAID invoices are excluded from open AP; payment and settlement evidence is not reconciled in this phase.
- Supplier returns are not netted against AP because a supplier credit-note/AP journal linkage is not present in the inspected return schema.
- Three-way match evidence is checked for existence, not recalculated line-by-line in this run.
- Tax components, withholding/TDS, debit notes, foreign currency, landed cost and supplier advances remain out of scope.
- Finance/CA must confirm that PURCHASE credit account is the intended AP control account and that `total_amount` is gross payable amount.
