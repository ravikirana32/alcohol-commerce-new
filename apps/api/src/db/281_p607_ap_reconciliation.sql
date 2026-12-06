-- P607: append-only supplier payable / GRN-to-AP reconciliation evidence.
CREATE TABLE IF NOT EXISTS p607_ap_reconciliation_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organisation_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
 as_of_date date NOT NULL,
 payable_account_id uuid REFERENCES finance_accounts(id),
 subledger_open_payables numeric(18,2) NOT NULL DEFAULT 0,
 gl_payable_balance numeric(18,2) NOT NULL DEFAULT 0,
 value_variance numeric(18,2) NOT NULL DEFAULT 0,
 invoice_count integer NOT NULL DEFAULT 0 CHECK(invoice_count>=0),
 matched_invoice_count integer NOT NULL DEFAULT 0 CHECK(matched_invoice_count>=0),
 missing_posting_count integer NOT NULL DEFAULT 0 CHECK(missing_posting_count>=0),
 unmatched_grn_count integer NOT NULL DEFAULT 0 CHECK(unmatched_grn_count>=0),
 unsupported_status_count integer NOT NULL DEFAULT 0 CHECK(unsupported_status_count>=0),
 finding_count integer NOT NULL DEFAULT 0 CHECK(finding_count>=0),
 run_status varchar(16) NOT NULL CHECK(run_status IN ('CLEAN','EXCEPTIONS')),
 findings jsonb NOT NULL DEFAULT '[]'::jsonb,
 criteria_version varchar(24) NOT NULL DEFAULT 'P607.1',
 created_by uuid REFERENCES users(id),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_p607_ap_runs_org_created ON p607_ap_reconciliation_runs(organisation_id,created_at DESC);
CREATE OR REPLACE FUNCTION p607_prevent_ap_run_mutation() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'P607 AP reconciliation evidence is append-only'; END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_p607_ap_runs_immutable ON p607_ap_reconciliation_runs;
CREATE TRIGGER trg_p607_ap_runs_immutable BEFORE UPDATE OR DELETE ON p607_ap_reconciliation_runs
 FOR EACH ROW EXECUTE FUNCTION p607_prevent_ap_run_mutation();
