# P631 Implementation — Inventory Ledger, Batch/FEFO, Costing and COGS

**Version:** 0.631.0-dev  
**Baseline:** P513–P630 cumulative 0.630.0-dev

## Implemented
- Added `inventoryLedger.ts` primitives for three-decimal milli-unit precision, signed balance deltas, deterministic FEFO allocation (expiry, receipt time, stable ID), and recipe ingredient scaling.
- Batch consume and restore paths now reject quantities beyond three decimal places. Existing transactional batch row locks and expired-batch filtering are retained.
- FIFO cost consumption now rounds the aggregate extended cost once, distributes cents deterministically across detail rows, scopes layer updates to organisation/outlet/product, and checks that the locked layer still has the requested quantity.
- Cost consumption events record their stock movement ID. Idempotent replay rejects a different movement identity where available.
- Added migration 293 with the movement identity column, FEFO/cost evidence indexes, corrected supported cost-layer source-type constraint including OPENING, and read-only COGS evidence view.
- Added `GET /finance/inventory-cogs` with date/outlet filters. Response explicitly states it is operational FIFO COGS evidence and not a posted GL journal.
- Added unit tests for precision, signed balance safety, FEFO order/expiry exclusion, recipe scaling, FIFO aggregate rounding and replay conflicts.

## Not implemented / deliberately not claimed
- No automatic GL journal posting.
- No blanket assumption of cost for uncovered stock; cost exceptions remain open.
- No claim that batch ledger equals stock balance until PostgreSQL reconciliation tests run.
- No claim that recipes/open bottles are fully costed through every bar, refund, wastage and comp workflow.
