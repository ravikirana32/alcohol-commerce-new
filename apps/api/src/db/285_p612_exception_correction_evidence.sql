-- P612: append-only evidence linked to an exact immutable reconciliation finding.
CREATE TABLE IF NOT EXISTS p612_exception_correction_evidence (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organisation_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
 phase_code varchar(4) NOT NULL CHECK(phase_code IN ('P603','P604','P605','P606','P607','P608')),
 run_id uuid NOT NULL,
 finding_index integer NOT NULL CHECK(finding_index>=0),
 finding_fingerprint char(64) NOT NULL CHECK(finding_fingerprint ~ '^[a-f0-9]{64}$'),
 evidence_type varchar(32) NOT NULL CHECK(evidence_type IN ('DOCUMENT_REFERENCE','TICKET_REFERENCE','TRANSACTION_REFERENCE','EXPLANATION','OTHER')),
 evidence_reference varchar(500),
 description text NOT NULL CHECK(length(trim(description))>=10 AND length(description)<=3000),
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),
 evidence_fingerprint char(64) NOT NULL CHECK(evidence_fingerprint ~ '^[a-f0-9]{64}$'),
 recorded_by uuid NOT NULL REFERENCES users(id),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_p612_exception_evidence_finding
 ON p612_exception_correction_evidence(organisation_id,phase_code,run_id,finding_index,created_at DESC);
CREATE OR REPLACE FUNCTION p612_reject_evidence_mutation() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'P612 correction evidence is append-only'; END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_p612_exception_evidence_immutable ON p612_exception_correction_evidence;
CREATE TRIGGER trg_p612_exception_evidence_immutable BEFORE UPDATE OR DELETE ON p612_exception_correction_evidence
 FOR EACH ROW EXECUTE FUNCTION p612_reject_evidence_mutation();
