# P612 Test Plan

## Static checks
1. Run `node scripts/verify-p612-exception-evidence.mjs`.
2. Run `node scripts/check-typescript-syntax.mjs`.
3. Run `python3 scripts/verify-migrations.py`.

## PostgreSQL/API acceptance required
- Apply migration 285 to a disposable PostgreSQL database.
- Verify migration idempotency and trigger rejection for UPDATE and DELETE.
- Verify each allowlisted phase returns its exact finding; reject unknown phase, malformed UUID/index, absent run and out-of-range index.
- Verify organisation A cannot inspect or append evidence to organisation B's run.
- Verify finance:view can read but cannot append; finance:manage can append.
- Verify evidence type/reference validation, actor attribution, timestamps and SHA-256 fingerprints.
- Verify repeated evidence submissions remain distinct append-only records.
- Verify source run JSON and finding count remain byte-for-byte unchanged after evidence capture.
- Browser test responsive drill-down, evidence form, validation and error states.

## Not run in this delivery
PostgreSQL integration, authenticated API tests, browser E2E, accessibility audit, production build and Finance UAT.
