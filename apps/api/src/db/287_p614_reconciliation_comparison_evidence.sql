-- P614: append-only audit evidence for source-specific reconciliation comparisons.
CREATE TABLE IF NOT EXISTS p614_reconciliation_comparison_evidence (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organisation_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
 phase_code varchar(4) NOT NULL CHECK(phase_code IN ('P603','P604','P605','P606','P607','P608')),
 source_run_id uuid NOT NULL, recheck_run_id uuid NOT NULL,
 source_fingerprint char(64) NOT NULL, recheck_fingerprint char(64) NOT NULL,
 comparison_payload jsonb NOT NULL, compared_by uuid REFERENCES users(id), compared_at timestamptz NOT NULL DEFAULT now(),
 CHECK(source_run_id<>recheck_run_id)
);
CREATE INDEX IF NOT EXISTS idx_p614_comparison_org_time ON p614_reconciliation_comparison_evidence(organisation_id,compared_at DESC);
CREATE OR REPLACE FUNCTION p614_prevent_comparison_mutation() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'P614 comparison evidence is append-only'; END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_p614_comparison_immutable ON p614_reconciliation_comparison_evidence;
CREATE TRIGGER trg_p614_comparison_immutable BEFORE UPDATE OR DELETE ON p614_reconciliation_comparison_evidence FOR EACH ROW EXECUTE FUNCTION p614_prevent_comparison_mutation();
