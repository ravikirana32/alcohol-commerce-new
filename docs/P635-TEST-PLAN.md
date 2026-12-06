# P635 Test Plan

## Automated policy tests
- Valid invoice evidence normalization.
- Duplicate/empty tax snapshot set rejection.
- Invalid place-of-supply rejection.
- Deterministic evidence hash.

## API boundary tests
- Authentication and organisation scope required.
- Create/read permissions required.
- Only final retail/bar source states accepted.
- Source lines and selected tax snapshots must match.
- Invoice number and source uniqueness are database-enforced.

## Browser test
- Tax & Pricing workspace displays invoice evidence register.
- Non-certification warning is visible.
- Evidence registration action is present.

## Required runtime acceptance (not implied by static verification)
1. Apply migration 297 on disposable PostgreSQL and verify rollback/reapply behavior.
2. Test cross-tenant and cross-outlet source/snapshot IDOR denial.
3. Test missing snapshot, duplicated snapshot, unrelated snapshot and legacy line scenarios.
4. Test concurrent duplicate invoice requests.
5. Test immutability at database privilege and trigger levels.
6. Run Playwright with authenticated API and PostgreSQL fixtures.
7. Validate statutory fields and formats with jurisdiction-specific legal/tax adviser before enabling issuance.
