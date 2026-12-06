-- P608: append-only cash and bank reconciliation evidence.
CREATE TABLE IF NOT EXISTS p608_cash_bank_reconciliation_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organisation_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
 from_date date NOT NULL,
 to_date date NOT NULL,
 closed_shift_count integer NOT NULL DEFAULT 0 CHECK(closed_shift_count>=0),
 cash_declared_total numeric(18,2) NOT NULL DEFAULT 0,
 cash_expected_total numeric(18,2) NOT NULL DEFAULT 0,
 cash_variance_total numeric(18,2) NOT NULL DEFAULT 0,
 cash_count_total numeric(18,2) NOT NULL DEFAULT 0,
 cash_count_variance_total numeric(18,2) NOT NULL DEFAULT 0,
 bank_statement_line_count integer NOT NULL DEFAULT 0 CHECK(bank_statement_line_count>=0),
 bank_matched_total numeric(18,2) NOT NULL DEFAULT 0,
 bank_settlement_total numeric(18,2) NOT NULL DEFAULT 0,
 bank_variance_total numeric(18,2) NOT NULL DEFAULT 0,
 unmatched_bank_line_count integer NOT NULL DEFAULT 0 CHECK(unmatched_bank_line_count>=0),
 finding_count integer NOT NULL DEFAULT 0 CHECK(finding_count>=0),
 run_status varchar(16) NOT NULL CHECK(run_status IN ('CLEAN','EXCEPTIONS')),
 findings jsonb NOT NULL DEFAULT '[]'::jsonb,
 criteria_version varchar(24) NOT NULL DEFAULT 'P608.1',
 created_by uuid REFERENCES users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(from_date<=to_date)
);
CREATE INDEX IF NOT EXISTS idx_p608_cash_bank_runs_org_created ON p608_cash_bank_reconciliation_runs(organisation_id,created_at DESC);
CREATE OR REPLACE FUNCTION p608_prevent_cash_bank_run_mutation() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'P608 cash/bank reconciliation evidence is append-only'; END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_p608_cash_bank_runs_immutable ON p608_cash_bank_reconciliation_runs;
CREATE TRIGGER trg_p608_cash_bank_runs_immutable BEFORE UPDATE OR DELETE ON p608_cash_bank_reconciliation_runs
 FOR EACH ROW EXECUTE FUNCTION p608_prevent_cash_bank_run_mutation();
