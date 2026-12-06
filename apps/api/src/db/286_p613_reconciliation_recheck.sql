-- P613: independently reviewed recheck attestations; source runs remain immutable.
CREATE TABLE IF NOT EXISTS p613_recheck_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organisation_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
 phase_code varchar(4) NOT NULL CHECK(phase_code IN ('P603','P604','P605','P606','P607','P608')),
 source_run_id uuid NOT NULL,
 source_finding_index integer NOT NULL CHECK(source_finding_index>=0),
 source_finding_fingerprint char(64) NOT NULL CHECK(source_finding_fingerprint ~ '^[a-f0-9]{64}$'),
 recheck_run_id uuid NOT NULL,
 recheck_run_created_at timestamptz NOT NULL,
 recheck_findings_fingerprint char(64) NOT NULL CHECK(recheck_findings_fingerprint ~ '^[a-f0-9]{64}$'),
 requester_note text NOT NULL CHECK(length(trim(requester_note))>=10 AND length(requester_note)<=2000),
 status varchar(20) NOT NULL DEFAULT 'PENDING_REVIEW' CHECK(status IN ('PENDING_REVIEW','RECHECKED_CLEAR','REMAINS_OPEN','CANCELLED')),
 requested_by uuid NOT NULL REFERENCES users(id),
 reviewed_by uuid REFERENCES users(id),
 reviewed_at timestamptz,
 review_reason text,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(source_run_id<>recheck_run_id),
 CHECK((status='PENDING_REVIEW' AND reviewed_by IS NULL AND reviewed_at IS NULL) OR (status<>'PENDING_REVIEW' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_p613_recheck_org_source ON p613_recheck_requests(organisation_id,phase_code,source_run_id,source_finding_index,created_at DESC);
CREATE TABLE IF NOT EXISTS p613_recheck_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organisation_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
 request_id uuid NOT NULL REFERENCES p613_recheck_requests(id) ON DELETE RESTRICT,
 action varchar(24) NOT NULL CHECK(action IN ('REQUESTED','RECHECKED_CLEAR','REMAINS_OPEN','CANCELLED')),
 actor_id uuid NOT NULL REFERENCES users(id),
 reason text NOT NULL CHECK(length(trim(reason))>=10 AND length(reason)<=2000),
 event_payload jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(event_payload)='object'),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_p613_recheck_events_org_request ON p613_recheck_events(organisation_id,request_id,created_at,id);
CREATE OR REPLACE FUNCTION p613_reject_recheck_mutation() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'P613 recheck events are append-only'; END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_p613_recheck_events_immutable ON p613_recheck_events;
CREATE TRIGGER trg_p613_recheck_events_immutable BEFORE UPDATE OR DELETE ON p613_recheck_events FOR EACH ROW EXECUTE FUNCTION p613_reject_recheck_mutation();
CREATE OR REPLACE FUNCTION p613_guard_recheck_transition() RETURNS trigger AS $$
BEGIN
 IF OLD.status <> 'PENDING_REVIEW' OR NEW.status NOT IN ('RECHECKED_CLEAR','REMAINS_OPEN','CANCELLED')
    OR NEW.id<>OLD.id OR NEW.organisation_id<>OLD.organisation_id OR NEW.phase_code<>OLD.phase_code
    OR NEW.source_run_id<>OLD.source_run_id OR NEW.source_finding_index<>OLD.source_finding_index
    OR NEW.source_finding_fingerprint<>OLD.source_finding_fingerprint OR NEW.recheck_run_id<>OLD.recheck_run_id
    OR NEW.recheck_run_created_at<>OLD.recheck_run_created_at OR NEW.recheck_findings_fingerprint<>OLD.recheck_findings_fingerprint
    OR NEW.requester_note<>OLD.requester_note OR NEW.requested_by<>OLD.requested_by OR NEW.created_at<>OLD.created_at
    OR NEW.reviewed_by IS NULL OR NEW.reviewed_at IS NULL OR NEW.review_reason IS NULL THEN
   RAISE EXCEPTION 'P613 recheck request permits one controlled review transition only';
 END IF;
 RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_p613_recheck_transition ON p613_recheck_requests;
CREATE TRIGGER trg_p613_recheck_transition BEFORE UPDATE ON p613_recheck_requests FOR EACH ROW EXECUTE FUNCTION p613_guard_recheck_transition();
CREATE OR REPLACE FUNCTION p613_reject_recheck_delete() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'P613 recheck requests are retained as audit evidence'; END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_p613_recheck_requests_no_delete ON p613_recheck_requests;
CREATE TRIGGER trg_p613_recheck_requests_no_delete BEFORE DELETE ON p613_recheck_requests FOR EACH ROW EXECUTE FUNCTION p613_reject_recheck_delete();
