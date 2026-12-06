-- P631: inventory ledger, batch FEFO and FIFO cost evidence hardening.
-- Existing rows remain valid; new cost events retain the stock movement identity.
ALTER TABLE inventory_cost_consumption_events
  ADD COLUMN IF NOT EXISTS movement_id UUID REFERENCES stock_movements(id) ON DELETE RESTRICT;

-- P595 originally constrained source types before OPENING was used by the cost-layer service.
ALTER TABLE inventory_cost_layers DROP CONSTRAINT IF EXISTS inventory_cost_layers_source_type_check;
ALTER TABLE inventory_cost_layers ADD CONSTRAINT inventory_cost_layers_source_type_check
  CHECK (source_type IN ('GOODS_RECEIPT','OPENING','RETURN','ADJUSTMENT','MANUAL_RECEIPT','INVENTORY_BATCH','STOCK_TRANSFER'));

CREATE INDEX IF NOT EXISTS idx_inventory_batches_fefo
  ON inventory_batches(organisation_id,outlet_id,product_id,expiry_date,received_at,id)
  WHERE remaining_units > 0;
CREATE INDEX IF NOT EXISTS idx_inventory_cost_events_movement
  ON inventory_cost_consumption_events(organisation_id,outlet_id,movement_id)
  WHERE movement_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_inventory_cost_events_created
  ON inventory_cost_consumption_events(organisation_id,created_at,source_type);

-- Detail allocation must reconcile to its event. This view intentionally reports
-- operational COGS evidence only; it does not create or post GL journals.
CREATE OR REPLACE VIEW p631_inventory_cogs_evidence AS
SELECT e.organisation_id,e.outlet_id,e.product_id,e.source_type,e.source_id,e.movement_id,
       e.requested_units,e.covered_units,(e.requested_units-e.covered_units)::numeric(14,3) AS uncosted_units,
       e.extended_cost,e.fully_costed,e.created_at
  FROM inventory_cost_consumption_events e;
