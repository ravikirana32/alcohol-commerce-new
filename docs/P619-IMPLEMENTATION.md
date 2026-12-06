# P619 — Persisted comparison evidence versioning and replay integrity

## Delivered
- Added migration `289_p619_comparison_evidence_replay_integrity.sql`.
- Added `policy_version` and `fingerprint_algorithm` metadata to durable comparison evidence.
- Added a partial unique index for `(organisation_id, comparison_fingerprint)` so duplicate submissions cannot create duplicate P619 evidence.
- New comparison evidence uses `P619_CANONICAL_JSON_V1`, a recursively key-sorted JSON representation that preserves array order.
- Comparison POST now returns an existing row on exact replay; concurrent duplicate inserts are handled with `ON CONFLICT DO NOTHING` and a tenant-scoped reread.
- Added `GET /api/v1/finance/reconciliation/exceptions/comparison-evidence/:evidenceId/verify`.
- Replay verification reloads both source runs from the fixed P603-P608 table allowlist, recalculates source and candidate fingerprints, reruns the P618 comparison policy, compares the stored payload and recomputes the comparison fingerprint.
- Legacy P614/P615/P618 rows remain unversioned and are reported as `LEGACY_UNVERSIONED`; no historical policy metadata is fabricated.
- Evidence remains append-only; source reconciliation runs and findings are not changed.

## Integrity outcomes
- `VERIFIED`: payload and all three fingerprints match.
- `INTEGRITY_MISMATCH`: one or more recomputed values differ.
- `SOURCE_RUN_MISSING`: one or both referenced source runs are unavailable.
- `INVALID_PHASE`: stored phase is not in the fixed allowlist.
- `LEGACY_UNVERSIONED`: historical row has no P619 policy/algorithm metadata and cannot be certified under this replay contract.

## Safety
The verifier is read-only. It does not resolve findings, mutate reconciliation runs, post journals, change inventory/tax/payment data, or alter period-close state. All reads are organisation scoped. P619 does not enable cross-version criteria compatibility.

## Verification
Run `npm run verify:p619`, `npm run check:syntax`, and `npm run verify:migrations`. PostgreSQL runtime, duplicate concurrent POST, API auth/tenant isolation, browser and Finance UAT remain pending.
