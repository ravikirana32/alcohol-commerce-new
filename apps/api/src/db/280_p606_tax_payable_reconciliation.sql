-- P606: append-only tax subledger-to-control-account reconciliation evidence.
CREATE TABLE IF NOT EXISTS p606_tax_reconciliation_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organisation_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
 as_of_date date NOT NULL,
 tax_account_id uuid REFERENCES finance_accounts(id),
 subledger_tax numeric(18,2) NOT NULL DEFAULT 0,
 gl_tax_liability numeric(18,2) NOT NULL DEFAULT 0,
 value_variance numeric(18,2) NOT NULL DEFAULT 0,
 source_document_count integer NOT NULL DEFAULT 0 CHECK(source_document_count>=0),
 missing_posting_count integer NOT NULL DEFAULT 0 CHECK(missing_posting_count>=0),
 snapshot_mismatch_count integer NOT NULL DEFAULT 0 CHECK(snapshot_mismatch_count>=0),
 finding_count integer NOT NULL DEFAULT 0 CHECK(finding_count>=0),
 run_status varchar(16) NOT NULL CHECK(run_status IN ('CLEAN','EXCEPTIONS')),
 findings jsonb NOT NULL DEFAULT '[]'::jsonb,
 criteria_version varchar(24) NOT NULL DEFAULT 'P606.1',
 created_by uuid REFERENCES users(id),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_p606_tax_runs_org_created ON p606_tax_reconciliation_runs(organisation_id,created_at DESC);
CREATE OR REPLACE FUNCTION p606_prevent_tax_run_mutation() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'P606 tax reconciliation evidence is append-only'; END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_p606_tax_runs_immutable ON p606_tax_reconciliation_runs;
CREATE TRIGGER trg_p606_tax_runs_immutable BEFORE UPDATE OR DELETE ON p606_tax_reconciliation_runs
 FOR EACH ROW EXECUTE FUNCTION p606_prevent_tax_run_mutation();
