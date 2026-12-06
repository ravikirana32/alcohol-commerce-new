-- P605: append-only inventory valuation to inventory control-account reconciliation evidence.
CREATE TABLE IF NOT EXISTS p605_inventory_reconciliation_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organisation_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
 as_of_date date NOT NULL,
 inventory_account_id uuid REFERENCES finance_accounts(id),
 account_balance numeric(18,2) NOT NULL DEFAULT 0,
 fifo_value numeric(18,2) NOT NULL DEFAULT 0,
 value_variance numeric(18,2) NOT NULL DEFAULT 0,
 stock_product_count integer NOT NULL DEFAULT 0 CHECK(stock_product_count>=0),
 unvalued_product_count integer NOT NULL DEFAULT 0 CHECK(unvalued_product_count>=0),
 open_cost_exception_count integer NOT NULL DEFAULT 0 CHECK(open_cost_exception_count>=0),
 finding_count integer NOT NULL DEFAULT 0 CHECK(finding_count>=0),
 run_status varchar(16) NOT NULL CHECK(run_status IN ('CLEAN','EXCEPTIONS')),
 findings jsonb NOT NULL DEFAULT '[]'::jsonb,
 criteria_version varchar(24) NOT NULL DEFAULT 'P605.1',
 created_by uuid REFERENCES users(id),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_p605_inventory_runs_org_created
 ON p605_inventory_reconciliation_runs(organisation_id,created_at DESC);
CREATE OR REPLACE FUNCTION p605_prevent_inventory_run_mutation() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'P605 inventory reconciliation evidence is append-only'; END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_p605_inventory_runs_immutable ON p605_inventory_reconciliation_runs;
CREATE TRIGGER trg_p605_inventory_runs_immutable BEFORE UPDATE OR DELETE
 ON p605_inventory_reconciliation_runs FOR EACH ROW EXECUTE FUNCTION p605_prevent_inventory_run_mutation();
