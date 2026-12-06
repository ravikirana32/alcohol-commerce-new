# P613 — Controlled reconciliation recheck and independent review

## Scope
P613 adds a controlled workflow to associate an existing P603–P608 exception with a newer run from the same reconciliation phase. It does not mutate the original run, findings, journal, inventory, tax, payment, or provider state.

## API
- `POST /api/v1/finance/reconciliation/exceptions/recheck-requests` — `finance:manage`; records source phase/run/finding, a newer candidate run, and requester rationale.
- `GET /api/v1/finance/reconciliation/exceptions/recheck-requests` — `finance:view`; tenant-scoped queue with optional status filter.
- `GET /api/v1/finance/reconciliation/exceptions/recheck-requests/:requestId/events` — `finance:view`; append-only event history.
- `POST /api/v1/finance/reconciliation/exceptions/recheck-requests/:requestId/review` — `finance:period:close`; independent maker-checker review.

## Controls
- Phase table identifiers come only from the fixed P603–P608 allowlist.
- Both source and candidate runs are loaded with authenticated organisation scope.
- Candidate run must be distinct and later than the source run.
- Source finding and candidate findings are SHA-256 fingerprinted; reviewer revalidates both snapshots before decision.
- Requester cannot review their own request.
- A request has one controlled transition from `PENDING_REVIEW` to `RECHECKED_CLEAR`, `REMAINS_OPEN`, or `CANCELLED`.
- Request records cannot be deleted; event records reject UPDATE/DELETE.
- `RECHECKED_CLEAR` is a human reviewer attestation only. It is not a universal semantic equivalence proof and does not automatically set the source finding to RESOLVED, clear P609 dispositions, bypass P610 close gates, or post accounting entries.

## Important limitation
P603–P608 findings do not share a proven canonical cross-phase issue identity. P613 therefore requires an independent reviewer to inspect the candidate run and attest the result. A future phase may add source-specific semantic comparators only after each finding contract is formally defined and covered by fixtures.
