# P644 Test Plan and Evidence

## Focused automated checks

```bash
npm run verify:p644
npm run test --workspace @acp/api -- --run test/p627PlatformAdminRoute.test.ts test/p644EntitlementMiddleware.test.ts
npm run build --workspace @acp/web
npm run check:syntax
npm run verify:migrations
```

The entitlement unit tests verify explicit-false denial, absent-key compatibility and platform-admin bypass. Platform route tests verify anonymous denial. These tests do not exercise PostgreSQL triggers or authenticated mutation behavior.

## Disposable PostgreSQL acceptance — NOT RUN

1. Apply migrations from empty and through the existing upgrade path, then rerun migration/status checks.
2. Set each supported limit independently. Test one below, exactly at, and above its cap for outlet creation, member invitations/acceptance, product creation/import, and variant creation/reactivation. Verify `PLAN_LIMIT_EXCEEDED` returns HTTP 409 with useful limit details.
3. Exercise concurrent creates at the cap and verify the database transaction lock prevents over-allocation.
4. Verify missing limit keys are unlimited; unsupported keys fail plan create/edit validation.
5. Set each portal entitlement to false and test tenant API denials; remove the key and verify legacy access; confirm platform-admin routes remain available.
6. Exercise tenant member role/status changes, invalid tenant-type roles, last-admin protection, cross-tenant outlet IDs, outlet-access replacement, and audit records.
7. Test subscription trial extension, end-date renewal, status changes, invalid dates, and non-active states. Confirm no automatic tenant suspension.
8. Create/issue/void invoices. Record partial external-transfer evidence; reject over-invoice evidence; accept evidence to partial total and exact total; verify only exact accepted total marks invoice paid. Confirm no payment, settlement or GL side effect.
9. Create/triage/resolve support cases and add internal notes; verify audit events and absence of impersonation/delivery behavior.
10. Run browser acceptance at desktop and mobile widths; check loading/error/empty states, forms, keyboard flow, and that destructive tests do not target seeded demo tenants.

## Current execution result

- TypeScript syntax check: 383 files, zero diagnostics.
- Web production build/typecheck: passed (existing Vite chunk-size warning).
- Focused API boundary and entitlement tests: 11/11 passed.
- P644 static verifier: 6/6 passed.
- Migration static check: 304 ordered migrations passed.
- API semantic build: blocked by pre-existing errors in `migrate.ts`, `authenticate.test.ts`, `barCheckout.ts`, `financeAutomation.ts`, `offlineSync.ts`, `procurement.ts`, and `promotions.ts`; no reported diagnostics were in the P644 route/middleware.
- PostgreSQL migration execution, quota-trigger runtime checks, authenticated API mutations, and browser acceptance: NOT RUN.

