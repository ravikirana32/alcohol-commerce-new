# P612 — Finance exception drill-down and correction evidence

## Scope
P612 adds tenant-scoped inspection of one exact P603–P608 reconciliation finding and append-only evidence capture. Source reconciliation runs and their findings are never updated.

## API
- `GET /api/v1/finance/reconciliation/exceptions/:phaseCode/:runId/:findingIndex` (`finance:view`): returns the exact stored finding, run timestamp, finding SHA-256, and associated evidence.
- `POST /api/v1/finance/reconciliation/exceptions/evidence` (`finance:manage`): appends evidence to an exact phase/run/index, with evidence type, optional reference, description, metadata, actor, timestamp, source-finding fingerprint and evidence fingerprint.
- Phase-to-table mapping is a static P603–P608 allowlist; no client-supplied SQL identifiers are used.

## Integrity and safety
- Every source lookup includes organisation scope.
- Finding fingerprints are calculated from the stored JSON finding.
- Evidence records are append-only at database level; UPDATE/DELETE are rejected.
- Evidence is not a resolution decision and does not assert that a correction occurred.
- No reconciliation rerun, journal posting, write-off, inventory adjustment, tax change, payment action or provider dispatch is triggered.
- The workspace displays the raw finding and evidence history; a finance user with `finance:manage` can append evidence.

## Known limitations
- P612 does not normalize phase-specific finding schemas; the exact original JSON is returned.
- It does not upload files. References point to separately controlled documents/tickets/transactions.
- It does not auto-resolve findings or establish that the underlying source is corrected. Reconciliation rerun and independent assessment remain manual/future work.
- Runtime database/API/browser acceptance has not been executed in this environment.
