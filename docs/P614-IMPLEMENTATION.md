# P614 — Reconciliation finding identity and conservative comparison

## Scope
Adds a read-only comparison endpoint for P603–P608 immutable reconciliation runs. It uses phase-specific identity fields, returns `PRESENT_IN_NEW_RUN`, `NOT_PRESENT_IN_NEW_RUN`, `AMBIGUOUS`, or `NON_COMPARABLE`, and requires a newer candidate run. It does not mark findings resolved or mutate source records.

## API
`GET /api/v1/finance/reconciliation/exceptions/compare?phaseCode=P603&sourceRunId=<uuid>&recheckRunId=<uuid>` — `finance:view`, organisation scoped.

## Identity profiles
- P603: `kind + id` (journal/account discriminator).
- P604: `batchId`.
- P605: `code + productId` or `code + accountId` where present.
- P606: `code + sourceId` where present.
- P607: `code + invoiceId` where present.
- P608: `code + shiftId` or `code + statementLineId` where present.

Missing required identity fields are explicitly non-comparable; duplicate candidate identities are ambiguous. No array-index or fuzzy fallback is used. Criteria-version changes are surfaced for reviewer attention.

## Limitations
The comparator only covers the identity shapes emitted by the current reconciliation implementation. New finding types require fixtures and explicit identity-profile updates. `NOT_PRESENT_IN_NEW_RUN` is not a resolution decision. PostgreSQL runtime, browser, Finance UAT and production build are not asserted by static checks.
