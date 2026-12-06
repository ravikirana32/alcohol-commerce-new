# P616 Test Plan

## Executed static fixture tests
- `npm run verify:p616` — 45/45 checks passed against the production comparator with P603–P608 fixtures. Initial fixture execution exposed incomplete required-key validation in P605–P608; the comparator was corrected to require both the discriminator and entity identifier.
- `node scripts/check-typescript-syntax.mjs` — 314 files, 0 syntax diagnostics; syntax transpilation only, not semantic typecheck.
- `python3 scripts/verify-migrations.py` — 288 ordered SQL files passed static validation; P616 adds no migration.
- P615 11/11, P614 10/10, and P613 13/13 regression verifiers.

## Required runtime acceptance (not performed)
1. API TypeScript semantic typecheck and production build.
2. PostgreSQL authenticated endpoint tests across all six source tables.
3. Tenant isolation and `finance:view` / `finance:manage` authorization tests.
4. Browser Finance workflow and mobile/accessibility acceptance.
5. Finance approval of representative real-world finding variants and identity fields.

The fixture set is representative and deterministic, not a substitute for Finance-approved production fixtures.
