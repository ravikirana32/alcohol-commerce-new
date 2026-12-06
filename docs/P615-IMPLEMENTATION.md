# P615 — Reconciliation comparison evidence and identity fixtures

## Delivered
- Added a Finance-managed POST comparison endpoint that validates the same tenant-scoped P603–P608 source runs and newer recheck run used by P614.
- Persisting a comparison writes an append-only row to `p614_reconciliation_comparison_evidence`; the original GET comparison endpoint remains read-only.
- Captures SHA-256 fingerprints for both findings snapshots and the canonical comparison payload, plus actor and timestamp.
- Added a tenant-scoped comparison evidence history endpoint.
- Duplicate stable identities in either the source or candidate run now produce `AMBIGUOUS`, rather than permitting misleading one-to-one matching.
- Added migration 288 for the durable comparison fingerprint and source-run lookup index.
- No finding is marked resolved and no ledger, tax, inventory, payment or period-close data is changed.

## API
- `POST /api/v1/finance/reconciliation/exceptions/compare` — `finance:manage`; body uses `phaseCode`, `sourceRunId`, `recheckRunId`.
- `GET /api/v1/finance/reconciliation/exceptions/comparison-evidence` — `finance:view`; returns latest 200 tenant-scoped records.
- Existing `GET .../exceptions/compare` remains read-only.

## Limitations
- Phase identity profiles still require Finance-approved fixture coverage for all emitted finding variants.
- The POST currently validates and persists a comparison but does not automatically resolve findings or satisfy period-close gates.
- Snapshot hashing uses JSON serialization of the stored findings arrays; it is an integrity fingerprint for this representation, not a digital signature or proof of source-system correctness.
