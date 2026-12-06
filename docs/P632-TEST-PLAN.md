# P632 Test Plan and Results

## Static checks executed
- `node scripts/verify-p632-procurement-payables.mjs` — 12/12 assertions passed.
- `node scripts/check-typescript-syntax.mjs` — 334 TypeScript files, 0 syntax diagnostics.
- `python3 scripts/verify-migrations.py` — 294 ordered SQL migrations passed static verification.

## Test source added
- `apps/api/src/services/supplierPayables.test.ts`: minor-unit invoice balances, over-allocation rejection, ageing bucket boundaries, advance remainder and payment allocation validation.
- `apps/api/test/p632SupplierPayablesRouteBoundary.test.ts`: unauthenticated read/create/approve/post/advance-allocation/ageing requests must be rejected.
- `tests/frontend/p632-procurement-payables.spec.ts`: browser workspace smoke test for supplier payment and AP ageing sections.

## Not run / not passed
- Vitest: not executed; dependency runner is not installed in this environment.
- PostgreSQL migration execution and API/database integration: not run.
- Playwright browser test: not run.
- Semantic TypeScript typecheck and production build: not run.
- Bank/provider certification and GL journal tests: not applicable to this phase; dispatch and GL posting are deliberately absent.

## Required acceptance matrix
1. Clean install migration and P631 upgrade migration.
2. Rerun migration and verify checksums.
3. Payment creation replay with same key/payload and conflict with changed payload.
4. Maker-checker approval and self-approval denial.
5. Foreign supplier/outlet/invoice IDs denied.
6. Two concurrent payments cannot overpay one invoice.
7. Posted payment replay does not duplicate allocation or invoice balance changes.
8. Advance remainder is correct and cannot be overallocated.
9. Advance allocation to another supplier's invoice is denied.
10. AP ageing reconciles for due date, payment terms fallback, partial/full paid and disputed invoices.
11. Browser supplier → PO → GRN → invoice → match → payment → advance allocation → ageing flow.

**Result:** static checks passed; runtime acceptance remains pending. No business feature status is promoted to database/browser E2E verified.
