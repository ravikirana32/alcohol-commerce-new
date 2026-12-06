# P601 — Maker-checker financial journal reversal workflow

## Objective
Complete the controlled reversal lifecycle already represented by `p536_reversal_requests`. Posted journals remain immutable; corrections are made only by a separately posted, balanced reversal journal after an independent reviewer approves the request.

## Implemented
- Requesters can request reversal of an organisation-scoped POSTED journal with a reason of at least 10 characters.
- DRAFT, VOID, missing, and P601 reversal journals cannot be reversed.
- A journal can have only one reversal request; duplicate requests return conflict.
- Requests are visible through a tenant-scoped list and append-only event history.
- Only users with `finance:reverse:approve` can review; default grants are limited to RETAIL_OWNER and BAR_OWNER.
- Maker-checker separation is enforced: requester cannot approve or reject their own request.
- Rejection records reviewer, timestamp and reason without creating a journal.
- Approval requires an open accounting period when a period covers the current date.
- Approval creates a new journal dated today, swaps every original debit/credit line, verifies the original lines are balanced, posts the reversal and links it to the request in one database transaction.
- Original posted journal is not edited or deleted.
- Decision events are append-only at the database layer.

## Database
Migration `275_p601_financial_reversal_workflow.sql` adds a unique reversal journal link, `p601_reversal_events`, its lookup index, append-only trigger, and owner approval permissions.

## API
- `POST /api/v1/finance/journals/:journalId/reversal-requests`
- `GET /api/v1/finance/reversal-requests?status=PENDING|APPROVED|REJECTED`
- `GET /api/v1/finance/reversal-requests/:requestId/events`
- `POST /api/v1/finance/reversal-requests/:requestId/review` with `{ "decision": "APPROVE"|"REJECT", "reason": "..." }`

## Tests and validation
- Pure policy tests cover reversible status, maker-checker separation, debit/credit inversion, malformed lines and unbalanced originals.
- Static verifier checks migration, routes, permission gates, transaction boundaries and immutable event evidence.
- Run `npm run test:api:p601` and `npm run verify:p601`.
- Clean/upgrade PostgreSQL migration execution and authenticated multi-tenant API tests remain required; they are not inferred from static checks.

## Safety boundaries / not included
- No automatic chargeback, refund, tax, supplier-credit, or payment webhook journal generation is introduced.
- No live provider refund or bank feed dispatch.
- No edit/delete of posted journals.
- Reversal of a reversal is prohibited; correcting an approved reversal requires a separately designed adjustment workflow.
- Finance owner must approve operational use and validate period/date policy before production.
