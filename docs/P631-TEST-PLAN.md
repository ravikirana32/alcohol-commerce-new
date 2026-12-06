# P631 Test Plan and Results

## Automated source tests added
- `apps/api/src/services/inventoryLedger.test.ts`: milli-unit precision, signed deltas, FEFO expiry/order/insufficient stock and recipe scaling.
- `apps/api/src/services/inventoryCosting.test.ts`: aggregate cent allocation, event movement identity and replay conflict.

## Static verification
Run `npm run verify:p631`, `npm run check:syntax`, `npm run verify:migrations`, plus historical P600–P630 verifiers.

## Runtime acceptance required
- `npm run test:p631:inventory --workspace @acp/api` and full Vitest suite.
- Apply migration 293 on empty and P630-upgrade PostgreSQL databases; verify repeat migration and rollback/recovery.
- Test concurrent FEFO consumers, transfers, stocktakes, returns, FIFO cost consumption and idempotent retries against PostgreSQL.
- Run authenticated API and Playwright flows for retail checkout, bar bottle/peg sale, recipe ingredient depletion, wastage, returns and refunds.
- Run semantic typecheck, production build, inventory-to-GL reconciliation and Finance/Operations UAT.

Runtime tests are not reported as passed unless executed with dependencies and PostgreSQL available.
