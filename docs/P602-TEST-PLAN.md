# P602 Test Plan

## Policy cases
- Posted and balanced journal => CLEAN.
- Missing journal => JOURNAL_MISSING.
- Draft/unposted journal => JOURNAL_NOT_POSTED.
- One-paisa debit/credit mismatch => JOURNAL_UNBALANCED.

## Database/API acceptance (not executed in this build)
1. Apply migration 276 on a clean database and an upgraded P601 database.
2. Verify UPDATE and DELETE on reconciliation run evidence are rejected.
3. Create fixtures for all four policy cases and verify persisted findings.
4. Verify one organisation cannot list or read another organisation's runs.
5. Verify missing `finance:manage` denies run creation and missing `finance:view` denies reads.
6. Verify zero-source run produces CLEAN with zero counts.
7. Load-test large organisations and bound result size/pagination before production.

## Commands
- `npm run verify:p602`
- `npm run check:syntax`
- `npm run verify:migrations`
- `npm run test --workspace @acp/api -- --run src/services/p602ReconciliationPolicy.test.ts` (requires installed workspace dependencies)
