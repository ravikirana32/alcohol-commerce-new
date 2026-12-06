# P601 Test Plan

## Policy unit tests
1. POSTED non-reversal journal is reversible.
2. DRAFT/VOID and P601_REVERSAL journals are rejected.
3. Requester and reviewer must differ.
4. Reversal lines invert debit and credit without changing account IDs.
5. Invalid, one-sided malformed, zero-value and unbalanced journals are rejected.

## API acceptance cases (execute against PostgreSQL)
- Tenant A cannot request or view Tenant B journal/reversal request.
- Missing journal returns 404; non-posted and reversal journal return 409.
- Short reason returns 400.
- Second request for same journal returns 409.
- Non-approver cannot review; requester cannot review own request.
- Rejection persists event and creates no journal.
- Approval in closed period returns 409 and creates no journal.
- Approval in open/no-configured-period creates exactly one posted reversal with swapped lines.
- Concurrent reviews produce one decision and at most one reversal.
- Event history cannot be updated or deleted.
- Original posted journal and lines remain unchanged.

## Commands
- `npm run test:api:p601`
- `npm run verify:p601`
- `npm run check:syntax`
- `npm run verify:migrations`

## Not executed in this build
PostgreSQL clean install/upgrade, Vitest runtime, authenticated API/tenant tests, Playwright, semantic typecheck, production build, finance UAT and statutory approval.
