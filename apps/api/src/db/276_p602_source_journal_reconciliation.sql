-- P602: durable source-posting to journal reconciliation runs and findings.
CREATE TABLE IF NOT EXISTS p602_reconciliation_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  run_status varchar(16) NOT NULL CHECK (run_status IN ('CLEAN','EXCEPTIONS')),
  source_posting_count integer NOT NULL CHECK (source_posting_count >= 0),
  clean_count integer NOT NULL CHECK (clean_count >= 0),
  exception_count integer NOT NULL CHECK (exception_count >= 0),
  debit_total numeric(18,2) NOT NULL DEFAULT 0,
  credit_total numeric(18,2) NOT NULL DEFAULT 0,
  findings jsonb NOT NULL DEFAULT '[]'::jsonb,
  criteria_version varchar(24) NOT NULL DEFAULT 'P602.1',
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (clean_count + exception_count = source_posting_count)
);
CREATE INDEX IF NOT EXISTS idx_p602_runs_org_created
  ON p602_reconciliation_runs(organisation_id, created_at DESC);
CREATE OR REPLACE FUNCTION p602_prevent_reconciliation_run_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'P602 reconciliation run evidence is append-only';
END; $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_p602_reconciliation_runs_immutable ON p602_reconciliation_runs;
CREATE TRIGGER trg_p602_reconciliation_runs_immutable
  BEFORE UPDATE OR DELETE ON p602_reconciliation_runs
  FOR EACH ROW EXECUTE FUNCTION p602_prevent_reconciliation_run_mutation();
