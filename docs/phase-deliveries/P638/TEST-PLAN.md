# P638 Test Plan

1. Run `npm run verify:p638` and all historical `verify-p*.mjs` checks.
2. Run API Vitest: `npm run test:api:p638`.
3. Run distributor browser tests: `npm run test:frontend:p638`; run Platform Admin and participant Trade Partners tests: `npm run test:frontend:trade`.
4. Run migration 299 on a clean PostgreSQL database and a P637-upgraded database; verify idempotent rerun, foreign keys, indexes, JSON fields and append-only triggers.
5. Authenticate as DISTRIBUTOR_ADMIN, SALES_REP, RETAIL_OWNER, BRAND_ADMIN, BRAND_ANALYST and PLATFORM_ADMIN. Verify role matrix, cross-tenant/outlet IDs, suspended organisations and wrong partner types.
6. Verify profile edits reset verification to PENDING; platform review requires distributor:review and creates immutable evidence.
7. Verify only platform admin can assign an active retailer/bar outlet only to a verified distributor; assignment updates preserve actor/audit history.
8. Verify distributor outlet/order/dashboard queries cannot read another distributor's records.
9. Verify trade order transitions under concurrent requests; test duplicate dispatch, evidence idempotency expectations, delivery and buyer receipt/exception evidence.
10. Verify dispatch does not create GRN, inventory, AP, payout or GL rows.
11. Run accessibility/responsive/mobile browser checks, semantic typecheck, production build, dependency scan and distributor/platform/retailer/Finance/Legal UAT.
12. Run the Platform Admin browser flow for profile verification/rejection and outlet assignment create, update/reactivation and reasoned revocation.

Runtime acceptance is not claimed until these checks are executed and logs are retained.
