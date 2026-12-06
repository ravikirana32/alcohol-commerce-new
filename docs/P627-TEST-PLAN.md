# P627 Test Plan and Evidence

## Automated source tests added

`apps/api/test/p627PlatformAdminRoute.test.ts` exercises the actual Express app for the public operating-mode reference and anonymous denial for tenant directory, plan catalogue and provisioning routes. It requires API dependencies and configured database environment because importing the app loads the PostgreSQL pool.

## Static verifier

Run:

```bash
npm run verify:p627
```

Checks: platform permission and database-backed administrator guard; pending tenant provisioning/audit; constrained lifecycle transitions; active-plan subscription assignment and billing-disabled metadata; plan limits/entitlements migration; actor/tenant foreign keys; API route mount; permission-gated web navigation; tenant/plan UI flows; anonymous-denial test coverage.

## Regression checks

```bash
node scripts/verify-p627-platform-admin.mjs
node scripts/verify-p626-identity-rbac.mjs
node scripts/verify-p625-engineering-foundation.mjs
node scripts/verify-p624-feature-matrix.mjs
node scripts/check-typescript-syntax.mjs
python3 scripts/verify-migrations.py
```

Run every available `verify-p6*.mjs` verifier as regression.

## Required runtime acceptance (not claimed passed)

1. Clean `npm ci`, API Vitest suite and semantic typecheck/build.
2. Apply all migrations to a disposable PostgreSQL database from empty and upgrade from P626; test idempotent rerun.
3. Authenticated platform admin can list/provision tenants, create plans, assign subscriptions and perform allowed status transitions.
4. Tenant owner/manager, normal user, expired session, revoked session, disabled platform admin and stale JWT are denied all platform administration endpoints.
5. Cross-tenant identifiers cannot be used to mutate or inspect another tenant outside platform-admin scope.
6. Transaction rollback on invalid plan, duplicate plan code, audit insert failure and concurrent lifecycle updates.
7. Verify CLOSED is terminal and repeated status requests are handled predictably.
8. Playwright browser flow for Platform Admin, responsive layout, keyboard access, validation/error/empty/loading states.
9. Verify limits/entitlements are enforced in each relevant API and UI before describing them as operational entitlements.
10. Independent security review and SaaS commercial owner acceptance.

## Execution result in this environment

- P627 static verifier: 11/11 passed.
- P626 IAM regression verifier: 10/10 passed.
- P624 feature matrix verifier: 24/24 passed.
- All available P600–P627 static phase verifiers passed in the full regression run.
- TypeScript syntax transpilation: 320 files, zero diagnostics.
- Migration static verifier: 290 ordered SQL files passed.
- `npm ci --offline` was blocked by an uncached `zod@3.25.76` tarball; Vitest, semantic typecheck/build and runtime DB/browser tests therefore remain unrun.

## Evidence boundary

Static source verifier and syntax/migration checks do not prove PostgreSQL runtime, authenticated API/database behavior, browser E2E, billing, or production readiness. Keep PLT-001 and PLT-002 at `PARTIAL_FLOW`.
