# P610 — Finance Period-Close Reconciliation Gates

## Implemented
- Existing period-close checks now include the latest reconciliation run within the accounting period for P603-P608.
- Exceptions block close unless an independently approved waiver exists for the exact phase/run/period.
- Pending P609 exception dispositions block close even when an exception waiver exists.
- Missing phase runs are recorded as warnings, not blockers.
- A SHA-256 fingerprinted snapshot of reconciliation close evidence is persisted for every close attempt.
- Waiver request/review is maker-checker controlled; the requester cannot review their own waiver.
- Review requires `finance:period:close`; request requires `finance:manage`.
- Close evidence is readable through a tenant-scoped endpoint.

## APIs
- POST `/api/v1/finance/period-close/waivers` — `finance:manage`
- POST `/api/v1/finance/period-close/waivers/:waiverId/review` — `finance:period:close`
- GET `/api/v1/finance/periods/:periodId/close-evidence` — `finance:view`
- Existing POST `/api/v1/finance/periods/:periodId/close` now enforces P610 gates.

## Waiver body
`{ "periodId": "<uuid>", "phaseCode": "P603", "runId": "<uuid>", "reason": "documented reason, at least 10 characters" }`

Decision body:
`{ "decision": "APPROVED", "reason": "independent review rationale, at least 10 characters" }`

## Gate policy
- A latest in-period run with exceptions is a blocker unless its exact run has an approved waiver.
- A pending P609 disposition request is always a blocker.
- Missing reconciliation runs are warnings only.
- Existing trial balance, unbalanced journal, payment exception and cost exception checks remain in force.
- An approved waiver is not an accounting correction; it records an explicitly accepted exception for close governance.
- A fresh run supersedes the old run for the gate; a waiver is bound to its exact run and cannot carry over.

## Limitations
- Run selection is based on date overlap/as-of date and latest creation time; business owners must confirm period coverage rules.
- Severity classification, per-phase waiver policy and mandatory-run policy are not yet configured.
- No UI, notifications, close reopening workflow or signed external approval.
- PostgreSQL runtime, API role/tenant tests and Finance UAT pending.
