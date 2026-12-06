# P605 — Inventory valuation to GL reconciliation

## Delivered
- Added migration `279_p605_inventory_gl_reconciliation.sql` for append-only reconciliation run evidence.
- Added finance-authorized APIs: `POST /api/v1/finance/reconciliation/inventory/run`, `GET /api/v1/finance/reconciliation/inventory/runs`, and `GET /api/v1/finance/reconciliation/inventory/runs/:runId`.
- Uses active accounting mappings with `inventory_account_id`; exactly one distinct mapped control account is required and it must be an active, postable ASSET account.
- Compares current remaining FIFO cost layers and stock balances by product/outlet, then compares INR FIFO value to the mapped account's posted debit-minus-credit balance through CURRENT_DATE.
- Reports quantity/layer mismatches, unvalued stock, non-INR layers, open cost exceptions, missing/ambiguous/invalid mapping, and GL-to-subledger value variance.
- Stores the result and detailed findings as append-only evidence. No journal, cost-layer, or stock-balance mutation is performed.

## Important limitations
- This is a current-state stock/cost-layer snapshot, not a historical as-of inventory snapshot. The GL side is measured through CURRENT_DATE; a historical period-end comparison is not claimed.
- INR only. Multi-currency translation/consolidation is not implemented.
- One active inventory control account is required across active mappings. Organisations with separate inventory control accounts by outlet/product/category need a future mapping model.
- The reconciliation identifies differences but does not determine their accounting cause or automatically post corrections.
- Runtime PostgreSQL migration, API authentication/tenant isolation, concurrency, and Finance/CA acceptance remain pending unless separately executed and evidenced.

## Verification
Run `npm run verify:p605` and `npm run check:syntax` from the repository root, then `npm run verify:migrations`.
