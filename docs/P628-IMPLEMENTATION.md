# P628 — Retail Admin and Retail POS implementation

**Version:** 0.628.0-dev  
**Baseline:** P513–P627 cumulative 0.627.0-dev

## Scope and implementation

P628 strengthens the retail transaction-to-cashier-shift relationship while preserving existing retail catalogue, checkout, sales/refunds and shift workspaces.

### Retail checkout / cashier shift integrity
- A new retail sale requires an active `outlet_shifts` row for the selected organisation and outlet.
- The active shift row is selected `FOR UPDATE` inside the checkout transaction. Shift close also locks that row, serializing checkout and close.
- New `retail_sales` rows store `cashier_shift_id`.
- The committed idempotency replay path runs before requiring a currently open shift. This is deliberate: if the original sale committed but its HTTP response was lost, a retry after shift close must return the committed sale rather than fail with `OPEN_SHIFT_REQUIRED`.
- Shift preview and close include explicitly linked retail sales. Historical rows with a null shift link use the previous time-window calculation.

### Database
Migration `apps/api/src/db/291_p628_retail_shift_binding.sql` adds a nullable FK to `outlet_shifts` and a partial index. It remains nullable to preserve historic rows. New API writes populate it.

### Existing user workflows retained
- Retail POS uses server-resolved outlet prices/tax, idempotency key retry, compliance attestations, split tender, cart quantity controls and printable receipt preview.
- Sales & Refunds retains partial refund and exact returned quantity allocation for physical restock.
- Shift Management retains open, cash in/out, expected cash preview and declared cash close.
- Catalogue retains SKU/barcode, product variants and outlet price history.

## Deliberate non-scope
- Discounts/promotions and manager override are assigned to P630; P628 does not introduce unapproved discounting.
- Full exchange/void/tax reversal/provider refund/GL integration remains open in the relevant later phases.
- Physical printer/scanner/cash drawer and offline network certification require local acceptance.

## Safety
Live payment capture remains disabled. Retail checkout remains subject to server-side outlet, stock, price, tax and excise checks. P628 does not grant legal approval to sell alcohol or change P585 release gates.
