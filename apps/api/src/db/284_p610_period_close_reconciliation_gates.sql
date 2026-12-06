-- P610: period-close reconciliation gates and independently reviewed waivers.
CREATE TABLE IF NOT EXISTS p610_period_close_waivers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organisation_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
 period_id uuid NOT NULL REFERENCES p536_accounting_periods(id) ON DELETE CASCADE,
 phase_code varchar(4) NOT NULL CHECK(phase_code IN ('P603','P604','P605','P606','P607','P608')),
 run_id uuid NOT NULL,
 exception_count integer NOT NULL CHECK(exception_count>0),
 reason text NOT NULL CHECK(length(trim(reason))>=10 AND length(reason)<=2000),
 requested_by uuid NOT NULL REFERENCES users(id),
 status varchar(12) NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','APPROVED','REJECTED')),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organisation_id,period_id,phase_code,run_id)
);
CREATE TABLE IF NOT EXISTS p610_period_close_waiver_decisions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organisation_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
 waiver_id uuid NOT NULL REFERENCES p610_period_close_waivers(id) ON DELETE RESTRICT,
 decision varchar(12) NOT NULL CHECK(decision IN ('APPROVED','REJECTED')),
 reason text NOT NULL CHECK(length(trim(reason))>=10 AND length(reason)<=2000),
 decided_by uuid NOT NULL REFERENCES users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(waiver_id)
);
CREATE TABLE IF NOT EXISTS p610_period_close_reconciliation_evidence (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organisation_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
 period_id uuid NOT NULL REFERENCES p536_accounting_periods(id) ON DELETE RESTRICT,
 checked_by uuid NOT NULL REFERENCES users(id),
 blocker_count integer NOT NULL CHECK(blocker_count>=0),
 warning_count integer NOT NULL CHECK(warning_count>=0),
 evidence jsonb NOT NULL,
 evidence_hash char(64) NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_p610_close_evidence_org_period ON p610_period_close_reconciliation_evidence(organisation_id,period_id,created_at DESC);
CREATE OR REPLACE FUNCTION p610_guard_waiver_request() RETURNS trigger AS $$
BEGIN
 IF TG_TABLE_NAME='p610_period_close_waiver_requests' THEN RAISE EXCEPTION 'P610 waiver requests are immutable'; END IF;
 IF TG_TABLE_NAME='p610_period_close_waivers' AND TG_OP='UPDATE'
  AND OLD.status='PENDING' AND NEW.status IN ('APPROVED','REJECTED')
  AND (to_jsonb(NEW)-'status')=(to_jsonb(OLD)-'status') THEN RETURN NEW; END IF;
 RAISE EXCEPTION 'P610 close governance evidence is immutable';
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_p610_waivers_immutable ON p610_period_close_waivers;
CREATE TRIGGER trg_p610_waivers_immutable BEFORE UPDATE OR DELETE ON p610_period_close_waivers
 FOR EACH ROW EXECUTE FUNCTION p610_guard_waiver_request();
DROP TRIGGER IF EXISTS trg_p610_waiver_decisions_immutable ON p610_period_close_waiver_decisions;
CREATE TRIGGER trg_p610_waiver_decisions_immutable BEFORE UPDATE OR DELETE ON p610_period_close_waiver_decisions
 FOR EACH ROW EXECUTE FUNCTION p610_guard_waiver_request();
DROP TRIGGER IF EXISTS trg_p610_close_evidence_immutable ON p610_period_close_reconciliation_evidence;
CREATE TRIGGER trg_p610_close_evidence_immutable BEFORE UPDATE OR DELETE ON p610_period_close_reconciliation_evidence
 FOR EACH ROW EXECUTE FUNCTION p610_guard_waiver_request();
