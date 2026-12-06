# P634 Test Plan

## Automated policy tests

- Balanced two-line journal acceptance.
- Fractional minor-unit and unbalanced journal rejection.
- Independent reviewer requirement.
- Stale evidence rejection.
- Accounting-period overlap rejection and adjacent-period acceptance.

## API/database scenarios required on a provisioned runner

1. Same idempotency key + same journal payload returns one posted journal; same key + changed payload conflicts.
2. Concurrent duplicate key requests produce one journal and one immutable idempotency record.
3. Cross-tenant account, outlet, journal and period identifiers are rejected/not disclosed.
4. Journal posting rejects fewer than two lines, unbalanced totals, inactive/non-postable accounts and dates in CLOSED/LOCKED periods.
5. Database trigger rejects a direct posted journal with invalid lines or non-postable accounts.
6. Overlapping periods are rejected under concurrent insertion; adjacent periods are accepted.
7. Close checks passing create a PENDING request while period status remains OPEN.
8. Requestor cannot approve own request; unauthorized reviewer is denied.
9. Approval rejects if the close check is no longer latest, journals drift, exceptions appear, reconciliation run identity changes, evidence hash changes or period is no longer OPEN.
10. Independent approval closes period exactly once and appends immutable event evidence; rejection leaves period OPEN.
11. Trial balance, P&L, balance sheet, cash/bank movement and account activity reconcile to an independently calculated fixture.
12. Browser journey: run checks → see pending request → second reviewer approves/rejects → period status refreshes correctly.

## Environment execution status

- Static P634 verifier: executed; result recorded in `reports/P634-STATIC-VERIFICATION.txt`.
- TypeScript syntax transpilation: executed; result recorded in `reports/P634-TYPESCRIPT-SYNTAX.txt`.
- Migration ordering/static scan: executed; PostgreSQL migration execution not available.
- Vitest, semantic typecheck/build, PostgreSQL integration and Playwright browser tests must be executed on a provisioned environment. Do not interpret source test files or static checks as runtime acceptance.
