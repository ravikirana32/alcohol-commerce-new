# P608 — Cash and Bank Reconciliation

## Implemented
- Read-only reconciliation over a requested inclusive date range.
- Closed shift declared cash compared with expected cash and denomination count evidence.
- Detects missing close fields, declared/expected variances, missing denomination counts, and ambiguous counts entered by multiple distinct counters.
- Bank statement lines compared to linked settlement batch net amount and currency.
- Requires matched settlement evidence to be `BANK_CONFIRMED`; unmatched/variance lines are reported.
- Append-only run evidence with organisation-scoped history/detail APIs.

## APIs
- POST `/api/v1/finance/reconciliation/cash-bank/run` — `finance:manage`, body `{ "fromDate": "YYYY-MM-DD", "toDate": "YYYY-MM-DD" }`
- GET `/api/v1/finance/reconciliation/cash-bank/runs` — `finance:view`
- GET `/api/v1/finance/reconciliation/cash-bank/runs/:runId` — `finance:view`

## Safety
No cash ledger mutation, bank matching, settlement transition, journal posting, write-off or payment is performed.

## Limitations
- This phase reconciles shift operational close evidence and bank statement-to-settlement evidence; it does not claim a full cash/bank control-account GL reconciliation.
- Cash `expected_cash` is trusted as the value recorded by the existing shift close workflow; the underlying tender allocation-to-shift attribution is not independently reconstructed here.
- Bank statement amounts are activity lines, not a complete bank opening/closing balance statement.
- Cash denomination evidence is considered ambiguous when more than one distinct counter has entered a count for the shift.
- GL account mapping and journal balance reconciliation remain follow-up work.
