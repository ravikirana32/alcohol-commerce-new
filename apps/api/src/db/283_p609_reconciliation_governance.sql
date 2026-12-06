-- P609: reconciliation exception review/disposition evidence.
CREATE TABLE IF NOT EXISTS p609_exception_disposition_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organisation_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
 phase_code varchar(4) NOT NULL CHECK(phase_code IN ('P603','P604','P605','P606','P607','P608')),
 run_id uuid NOT NULL,
 finding_index integer NOT NULL CHECK(finding_index>=0),
 finding_fingerprint char(64) NOT NULL,
 reason text NOT NULL CHECK(length(trim(reason))>=5 AND length(reason)<=2000),
 requested_by uuid NOT NULL REFERENCES users(id),
 status varchar(16) NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','APPROVED','REJECTED')),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organisation_id,phase_code,run_id,finding_index,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_p609_pending_disposition
 ON p609_exception_disposition_requests(organisation_id,phase_code,run_id,finding_index)
 WHERE status='PENDING';
CREATE TABLE IF NOT EXISTS p609_exception_disposition_decisions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organisation_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
 request_id uuid NOT NULL REFERENCES p609_exception_disposition_requests(id) ON DELETE RESTRICT,
 decision varchar(12) NOT NULL CHECK(decision IN ('APPROVED','REJECTED')),
 decision_reason text NOT NULL CHECK(length(trim(decision_reason))>=5 AND length(decision_reason)<=2000),
 decided_by uuid NOT NULL REFERENCES users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(request_id)
);
CREATE OR REPLACE FUNCTION p609_prevent_disposition_mutation() RETURNS trigger AS $$
BEGIN
 IF TG_TABLE_NAME='p609_exception_disposition_requests' AND TG_OP='UPDATE'
   AND OLD.status='PENDING' AND NEW.status IN ('APPROVED','REJECTED')
   AND (to_jsonb(NEW)-'status')=(to_jsonb(OLD)-'status') THEN RETURN NEW; END IF;
 RAISE EXCEPTION 'P609 disposition evidence is immutable except one pending-to-decision transition';
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_p609_disposition_requests_immutable ON p609_exception_disposition_requests;
CREATE TRIGGER trg_p609_disposition_requests_immutable BEFORE UPDATE OR DELETE ON p609_exception_disposition_requests
 FOR EACH ROW EXECUTE FUNCTION p609_prevent_disposition_mutation();
DROP TRIGGER IF EXISTS trg_p609_disposition_decisions_immutable ON p609_exception_disposition_decisions;
CREATE TRIGGER trg_p609_disposition_decisions_immutable BEFORE UPDATE OR DELETE ON p609_exception_disposition_decisions
 FOR EACH ROW EXECUTE FUNCTION p609_prevent_disposition_mutation();
