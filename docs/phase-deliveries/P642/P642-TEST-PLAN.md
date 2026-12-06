# P642 Integrated Test Plan

## Test layers

| Layer | Command / evidence | Acceptance |
|---|---|---|
| Static release contract | `node scripts/verify-p642-integrated-release.mjs` | All P642 source/evidence invariants pass |
| Historical regression | Run all `scripts/verify-p*.mjs` verifiers available in the cumulative baseline | No regressions; record every exit code |
| TypeScript syntax | `npm run check:syntax` | Zero syntax diagnostics; not a semantic typecheck |
| Semantic typecheck | `npm run typecheck` | Must pass in provisioned dependency environment |
| Production build | `npm run build` | API and web builds pass with lockfile-resolved dependencies |
| API tests | `npm test` and focused P642/API test commands | Tests execute against configured test environment |
| PostgreSQL | `npm run db:migrate` on empty DB and P641-upgraded DB | Ordered migrations, constraints, triggers and seed verification pass |
| Browser | `npx playwright test --config playwright.frontend.config.ts tests/e2e/p642-integrated-journeys.spec.ts` | Browser shell smoke passes; then execute all scenario-specific E2E |
| Security | Tenant/outlet/role IDOR, session, device and replay tests | Independent security approval and retained report |
| Business acceptance | Retail, bar, distributor, brand, finance, legal/tax and support UAT | Named accountable approvals attached |

## Required scenarios

The authoritative scenario list is `reports/P642-INTEGRATED-ACCEPTANCE-MATRIX.json`. Each scenario must retain environment, build SHA, database migration version, test run ID, tenant/outlet/device actor IDs (non-secret), start/end timestamps, result, logs/traces, defect references and accountable reviewer.

## Negative tests

- Cross-tenant and cross-outlet object access must be denied.
- Revoked/suspended users and devices must not perform protected actions.
- Duplicate/out-of-order webhooks and offline events must not duplicate financial or stock effects.
- Unapproved legal/tax packs must not enable restricted sale or consumer experiences.
- No failed or conflicted event may be auto-closed or auto-posted.
- Payment, provider dispatch, offline alcohol posting and AI remain disabled unless their independent gates are approved.

## Status rule

A test is `PASS` only after actual execution in the declared environment and retention of evidence. Test source, mocks, static verifiers, syntax scans and documentation are not runtime PASS evidence.
