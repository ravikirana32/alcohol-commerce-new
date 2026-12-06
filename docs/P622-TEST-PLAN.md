# P622 Test Plan

1. `npm run test:api:p622` — HTTP-level route tests with mocked storage and a test authentication principal.
2. `npm run verify:p622` — static contract checks for test coverage and tenant-scoped route implementation.
3. Run P621, P620 and P619 verifiers as regressions.
4. Run TypeScript syntax and migration ordering checks.
5. In a configured environment, additionally run authenticated API tests against PostgreSQL with two organisations, role allow/deny cases, concurrent inserts during pagination, browser E2E, semantic typecheck and production build.

## Acceptance note
The mocked tenant-isolation assertions prove that both SQL statements receive the request organisation ID and contain an organisation predicate. They do not prove PostgreSQL RLS, live membership/session enforcement, or data isolation under a real database. Those remain release gates.
