-- P603: immutable GL reconciliation run and account/journal control evidence.
CREATE TABLE IF NOT EXISTS p603_gl_reconciliation_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organisation_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
 period_start date NOT NULL, period_end date NOT NULL,
 run_status varchar(16) NOT NULL CHECK(run_status IN ('CLEAN','EXCEPTIONS')),
 journal_count integer NOT NULL CHECK(journal_count>=0),
 account_count integer NOT NULL CHECK(account_count>=0),
 exception_count integer NOT NULL CHECK(exception_count>=0),
 debit_total numeric(18,2) NOT NULL DEFAULT 0, credit_total numeric(18,2) NOT NULL DEFAULT 0,
 findings jsonb NOT NULL DEFAULT '[]'::jsonb, criteria_version varchar(24) NOT NULL DEFAULT 'P603.1',
 created_by uuid REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(period_start<=period_end)
);
CREATE INDEX IF NOT EXISTS idx_p603_gl_runs_org_created ON p603_gl_reconciliation_runs(organisation_id,created_at DESC);
CREATE OR REPLACE FUNCTION p603_prevent_gl_run_mutation() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'P603 GL reconciliation evidence is append-only'; END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_p603_gl_runs_immutable ON p603_gl_reconciliation_runs;
CREATE TRIGGER trg_p603_gl_runs_immutable BEFORE UPDATE OR DELETE ON p603_gl_reconciliation_runs
 FOR EACH ROW EXECUTE FUNCTION p603_prevent_gl_run_mutation();
