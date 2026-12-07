# P627 Test Plan and Evidence

## Automated source tests added

`apps/api/test/p627PlatformAdminRoute.test.ts` exercises the actual Express app for the public operating-mode reference and anonymous denial for tenant directory, plan catalogue, provisioning, tenant administrator invitations, members, invitations, and audit-event routes. It requires API dependencies; importing the app loads the PostgreSQL pool.

## Static verifier

Run:

```bash
npm run verify:p627
```

Checks: platform permission and database-backed administrator guard; pending tenant provisioning/audit; constrained lifecycle transitions; active-plan subscription assignment and billing-disabled metadata; plan limits/entitlements migration; actor/tenant foreign keys; API route mount; permission-gated web navigation; modal and paginated tenant/plan UI; tenant administrator invitation/acceptance/revocation; existing-membership protection; paginated Organisation & Team directory, team/outlet/invitation/audit views and audited management dialogs; anonymous-denial test coverage.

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
8. Playwright browser flows for Platform Admin and Organisation & Team, including responsive layout, keyboard access, validation/error/empty/loading states, tenant filtering/pagination, member/outlet management and invitation workflows.
9. Verify tenant-admin invitation role mapping, one-time token handling, expiry, revocation, existing-account password proof, active/pending membership denial, explicitly invited suspended/revoked membership reactivation, and pending/suspended tenant sign-in behavior.
10. Verify limits/entitlements are enforced in each relevant API and UI before describing them as operational entitlements.
11. Independent security review and SaaS commercial owner acceptance.

P644 implements the bounded limit and entitlement keys and manual workflows; use `P644-TEST-PLAN.md` for the updated supported-key matrix and disposable-database acceptance steps. Those runtime checks are still NOT RUN.

## Execution result in this environment

- P627 static verifier: 18/18 passed, including Organisation & Team directory and workflow checks.
- P644 static verifier: 6/6 passed.
- P626 identity/RBAC verifier: 10/10 passed.
- Focused Platform Admin API route and entitlement tests: 11/11 passed, including anonymous denial for administration and tenant detail/invitation endpoints.
- Web production build passed (existing Vite large-chunk warning).
- TypeScript syntax transpilation: 383 files, zero diagnostics.
- Migration static verifier: 303 ordered SQL files passed.
- Docker API/web containers healthy; live API readiness and anonymous access boundary checks passed (protected routes 401; public operating-mode reference 200).
- Authenticated read-only Platform Admin Docker smoke passed: tenant directory, plans, tenant members, invitations and audit events returned successfully; the temporary admin session was logged out. No tenant, plan, subscription or invitation was changed.
- API TypeScript build attempted but remains blocked by unrelated existing diagnostics in `migrate.ts`, `authenticate.test.ts`, `barCheckout.ts`, `financeAutomation.ts`, `offlineSync.ts`, `procurement.ts` and `promotions.ts`.
- No authenticated tenant, plan, subscription, lifecycle or invitation mutation was performed. Full authenticated PostgreSQL, invitation acceptance, and admin-browser workflows remain unrun.

## Evidence boundary

Static source verifier and syntax/migration checks do not prove PostgreSQL runtime, authenticated API/database behavior, browser E2E, billing, or production readiness. Keep PLT-001 and PLT-002 at `PARTIAL_FLOW`.
