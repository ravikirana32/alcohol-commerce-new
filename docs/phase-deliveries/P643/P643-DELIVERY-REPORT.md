# P643 Delivery Report

## Summary
P643 adds an opt-in, repeatable local demo-data workflow to the P642 cumulative baseline and a role-by-role manual test pack. The existing demo user seeder is extended; no separate competing identity seeder is introduced.

## Files added/changed
- `apps/api/src/db/303_p643_demo_seed_registry.sql`
- `apps/api/src/db/seed-demo-users.ts`
- `apps/api/src/db/reset-demo-data.ts`
- `scripts/demo-data.sh`
- `scripts/write-demo-credentials.sh`
- `scripts/start.sh`
- `scripts/verify-p643-demo-seed.mjs`
- `docs/demo-testing/README.md`
- `docs/demo-testing/DATA-COVERAGE.md`
- `docs/demo-testing/roles/*.md` (13 role guides)
- `docs/phase-deliveries/P643/P643-TEST-PLAN.md`
- `RUNBOOK.md`, `.env.docker.example`, `.gitignore`, package versions/scripts and manifests.

## User workflow
1. Default: `DEMO_SEED_ON_START=false`; start only starts the app.
2. Optional auto seed: set `DEMO_SEED_ON_START=true` in `.env`; leave `DEMO_SEED_PASSWORD` blank to generate a 48-character local password, or supply a chosen 14–128 character password.
3. Manual seed: `./scripts/demo-data.sh seed`; password is requested without echo if not supplied in `.env` or environment.
4. Status: `./scripts/demo-data.sh status`.
5. Reset: `./scripts/demo-data.sh reset`, then type `RESET-DEMO`.
6. Credentials: root `.demo-credentials.txt`, generated with restrictive permissions and ignored by Git.

## Reset semantics
Only seeder-registered rows are deleted, in child-before-parent FK order. Demo sessions are revoked and demo user identities disabled. A reset is transactional: if a test-created dependent record prevents deletion, the transaction rolls back and reports the FK failure rather than force-deleting user work. The PostgreSQL volume is never removed. Re-seeding reactivates the demo identities and re-creates the fixture dataset.

## Role pack
13 guides are provided: PLATFORM_ADMIN, RETAIL_OWNER, RETAIL_MANAGER, CASHIER, OUTLET_MANAGER, BAR_OWNER, BAR_MANAGER, BARTENDER, BRAND_ADMIN, BRAND_ANALYST, DISTRIBUTOR_ADMIN, SALES_REP and AUDITOR. Each includes username/email, shared-password location, role-specific scenarios, cross-tenant/outlet security checks and a NOT RUN execution record.

## Verification boundary
- P643 static verifier: 24/24 passed.
- TypeScript syntax transpilation: 373 files, 0 diagnostics; the two new seeder/reset modules also transpile with 0 syntax diagnostics.
- Migration static verifier: 303 ordered migrations passed.
- `bash -n` passed for `start.sh`, `demo-data.sh` and `write-demo-credentials.sh`.
- Credential writer smoke test passed; generated file mode was 600 and file was removed after the check.
- Full API semantic typecheck remains blocked by missing installed dependencies/type declarations (`@types/node`, `bcryptjs`, `pg`, etc.).
- Docker and PostgreSQL are unavailable in the authoring environment, so migration 303, actual seeding, login, UI navigation, all role tests and reset were not executed. The source and docs do not claim these runtime checks passed.

## Safety
No real alcohol licence, statutory tax approval, provider payment, legal campaign approval, trusted device attestation, consent grant or posted financial record is fabricated. Existing feature flags and financial restrictions remain unchanged.
