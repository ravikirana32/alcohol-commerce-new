# P620 — Reconciliation evidence operational review workspace

## Scope
P620 adds an operational Finance review surface for immutable P614/P615 comparison evidence and the P619 integrity replay endpoint. It reuses the existing tenant-scoped, bounded list API and read-only verification API; no schema migration or new mutation endpoint is introduced.

## Delivered
- Comparison evidence list integrated into the Period-close control centre.
- Status filter for UNVERIFIED, VERIFIED, INTEGRITY_MISMATCH, LEGACY_UNVERSIONED, SOURCE_RUN_MISSING and INVALID_PHASE.
- Per-record read-only P619 verification with server-returned status and check details.
- Detail view for source/candidate run IDs, actor, timestamps, policy, algorithm, source/candidate/comparison fingerprints and persisted comparison payload.
- Legacy rows are labelled unversioned and are not falsely marked verified.
- Explicit distinction: integrity verification is not Finance approval, exception resolution or period-close authorization.
- Existing `finance:view` API permissions and organisation scoping are preserved.

## Data safety
No original evidence, source run, finding, journal, inventory, tax, payment or period-close record is modified. No migration is required.

## Verification
Run `npm run verify:p620`, `npm run verify:p619`, and `node scripts/check-typescript-syntax.mjs`. Browser/API/PostgreSQL runtime and Finance UAT remain separate acceptance requirements.
