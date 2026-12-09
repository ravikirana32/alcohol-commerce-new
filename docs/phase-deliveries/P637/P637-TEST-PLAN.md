# P637 test plan

## Automated source tests
- `apps/api/src/services/brandPortalPolicy.test.ts`: campaign transition, legal approval reference, claim benefit and evidence URI validation.
- `apps/api/test/p637BrandPortalHttpIntegration.test.ts`: actual Express/Supertest unauthenticated access denial.
- `apps/api/test/p637BrandPortalRouteBoundary.test.ts`: route authentication/scope, organisation guard, target outlet relationship, legal review, claim no-payout boundary and immutable audit schema.
- `tests/frontend/p637-brand-portal.spec.ts`: authenticated Brand navigation, profile, eligible outlet loading, asset/campaign UI and draft campaign creation using mocked API responses.

## Required runtime tests (not inferred from source)
1. Run migration 298 on disposable PostgreSQL; verify clean install and upgrade from P636.
2. Verify all brand APIs with authenticated BRAND_ADMIN, BRAND_ANALYST, retailer, bar and platform-admin identities.
3. Verify cross-tenant brand profile, campaign, asset, outlet and claim IDOR attempts are denied.
4. Verify campaign target list cannot include an outlet outside an active brand relationship or inactive outlet.
5. Verify platform review is unavailable to non-platform users and approval cannot occur without legal reference.
6. Verify activation fails after rejected review, missing review, or missing legal approval reference.
7. Verify claims require active campaign, targeted outlet, active relationship and outlet ownership; test duplicate claims concurrently.
8. Verify claim approval/rejection is auditable and append-only, submitted evidence fields cannot be altered, and no AP, GL, settlement or payout rows are created.
9. Verify audit/review UPDATE and DELETE are rejected by PostgreSQL triggers.
10. Run authenticated Playwright flows for brand admin and retailer/bar claim submission.
11. Run semantic typecheck, production build, API tests and browser tests with installed dependencies.
12. Obtain Brand, Legal/Compliance and Finance acceptance before enabling commercial benefits.
13. Run the Platform Admin brand oversight flow for profile verification/rejection and campaign approval/rejection, including required-reference validation.
