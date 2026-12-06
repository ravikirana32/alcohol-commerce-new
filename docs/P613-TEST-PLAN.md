# P613 Test Plan

## Static checks
- `node scripts/verify-p613-reconciliation-recheck.mjs`
- `node scripts/verify-p612-exception-evidence.mjs`
- `node scripts/verify-p611-period-close-workspace.mjs`
- `node scripts/verify-p610-period-close-governance.mjs`
- `node scripts/check-typescript-syntax.mjs`
- `python3 scripts/verify-migrations.py`

## Required runtime acceptance (not claimed by static checks)
1. Apply migration 286 twice on disposable PostgreSQL and verify idempotency, indexes, transition trigger, no-delete trigger, and immutable events.
2. For each P603–P608 phase, request a recheck against a later run; reject same-run, older-run, missing-run, missing-finding, and cross-organisation identifiers.
3. Verify requester cannot review own request; reviewer without `finance:period:close` is denied.
4. Verify reviewer decision revalidates both snapshot hashes and rejects stale/tampered snapshots.
5. Verify only one review transition is possible and event history cannot be updated/deleted.
6. Verify `RECHECKED_CLEAR` does not mutate source findings, P609 disposition, P610 close gates, journals, inventory, tax, payments, or provider state.
7. Run authenticated browser/mobile/accessibility and Finance UAT.

## Environment result
PostgreSQL/API/browser runtime, production build, semantic TypeScript typecheck and Finance UAT must be run in a configured deployment environment. They are not inferred from source-level checks.
