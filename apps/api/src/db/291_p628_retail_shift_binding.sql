-- P628: bind retail sales to the cashier shift that accepted the checkout.
-- Nullable for historical sales created before shift enforcement was introduced.
ALTER TABLE retail_sales
  ADD COLUMN IF NOT EXISTS cashier_shift_id UUID REFERENCES outlet_shifts(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_retail_sales_cashier_shift
  ON retail_sales(organisation_id, outlet_id, cashier_shift_id)
  WHERE cashier_shift_id IS NOT NULL;
