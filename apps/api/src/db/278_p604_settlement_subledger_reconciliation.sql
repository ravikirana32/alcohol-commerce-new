-- P604: immutable settlement subledger-to-GL reconciliation evidence.
CREATE TABLE IF NOT EXISTS p604_settlement_reconciliation_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organisation_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
 period_start date NOT NULL, period_end date NOT NULL,
 batch_count integer NOT NULL CHECK(batch_count>=0),
 clean_count integer NOT NULL CHECK(clean_count>=0),
 exception_count integer NOT NULL CHECK(exception_count>=0),
 gross_total numeric(18,2) NOT NULL DEFAULT 0,
 fee_total numeric(18,2) NOT NULL DEFAULT 0,
 net_total numeric(18,2) NOT NULL DEFAULT 0,
 findings jsonb NOT NULL DEFAULT '[]'::jsonb,
 criteria_version varchar(24) NOT NULL DEFAULT 'P604.1',
 created_by uuid REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(period_start<=period_end), CHECK(clean_count+exception_count=batch_count)
);
CREATE INDEX IF NOT EXISTS idx_p604_settlement_runs_org_created
 ON p604_settlement_reconciliation_runs(organisation_id,created_at DESC);
CREATE OR REPLACE FUNCTION p604_prevent_settlement_run_mutation() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'P604 settlement reconciliation evidence is append-only'; END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_p604_settlement_runs_immutable ON p604_settlement_reconciliation_runs;
CREATE TRIGGER trg_p604_settlement_runs_immutable BEFORE UPDATE OR DELETE
 ON p604_settlement_reconciliation_runs FOR EACH ROW EXECUTE FUNCTION p604_prevent_settlement_run_mutation();
