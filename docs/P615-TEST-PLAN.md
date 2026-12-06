# P615 Test Plan

## Static checks
- `npm run verify:p615`
- `node scripts/verify-p614-reconciliation-comparison.mjs`
- `node scripts/verify-p613-reconciliation-recheck.mjs`
- `node scripts/check-typescript-syntax.mjs`
- `python3 scripts/verify-migrations.py`

## Required runtime acceptance (not performed in this phase)
1. PostgreSQL clean install and upgrade from P614; verify migration 288 and append-only triggers.
2. Authenticated API tests for finance:view/manage permissions and organisation isolation.
3. Compare fixtures for P603–P608: same issue, changed fields, reordered arrays, absent issue, duplicate source identity, duplicate candidate identity, missing identity fields, and criteria-version changes.
4. Verify GET does not write; POST writes exactly one evidence row and repeated POSTs remain separate audit events.
5. Attempt UPDATE/DELETE on evidence and expect database rejection.
6. Browser Finance UAT, accessibility and mobile layout acceptance.

No production build, PostgreSQL runtime, browser suite or Finance UAT is claimed as passed.
