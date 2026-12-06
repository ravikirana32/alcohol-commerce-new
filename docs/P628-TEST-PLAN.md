# P628 — Test plan and evidence

## Static verification
Run:

```bash
node scripts/verify-p628-retail-pos.mjs
node scripts/verify-p627-platform-admin.mjs
node scripts/verify-p626-identity-rbac.mjs
node scripts/verify-p625-engineering-foundation.mjs
node scripts/verify-p624-feature-matrix.mjs
node scripts/check-typescript-syntax.mjs
python3 scripts/verify-migrations.py
```

## API test source
`apps/api/test/p628RetailShiftBoundary.test.ts` exercises unauthenticated denial for retail checkout, cashier shift open and retail sales read through the real Express app. Execute with:

```bash
npm run test --workspace @acp/api -- --run test/p628RetailShiftBoundary.test.ts
```

## Required runtime database cases (not executed here)
1. Migration 291 from empty DB and upgrade from P627; rerun safely; verify FK and partial index.
2. Retail checkout without open shift returns 409 `OPEN_SHIFT_REQUIRED` and creates no sale, payment or stock movement.
3. Checkout with open shift persists exact `cashier_shift_id`.
4. Concurrent checkout and shift close serialize; no sale posts after close snapshot.
5. Lost-response replay after shift close returns the original sale with `idempotentReplay=true`.
6. Same idempotency key with a different payload returns conflict.
7. Stock/tax/compliance failure rolls back all sale, payment and inventory changes.
8. Two sequential shifts reconcile only their linked new sales; historical null-linked rows use the legacy time-window fallback.
9. Mixed tender, cash refund, cash movement and declared-cash variance calculations reconcile correctly.
10. Cross-tenant/outlet IDOR attempts fail.

## Required browser cases (not executed here)
- SKU/barcode search, product add, quantity increment/decrement, remove and split tender.
- Successful checkout, duplicate retry and error recovery.
- Receipt preview/print and sales history/detail.
- Partial refund, over-refund denial and exact restock allocation.
- Shift open, cash in/out, preview, close, variance and permission denial.
- Keyboard/accessibility and tablet-width usability.

## Executed results
- P628 static verifier: 10/10.
- P627 verifier: 11/11.
- P626 IAM verifier: 10/10.
- P625 engineering verifier: 9/9.
- P624 feature matrix verifier: rerun required after current-phase and assessment updates.
- Runtime Vitest/PostgreSQL/Playwright, semantic typecheck and production build: NOT RUN in this environment.
