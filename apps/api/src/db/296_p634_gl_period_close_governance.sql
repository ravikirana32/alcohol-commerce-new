-- P634: GL evidence integrity, non-overlapping accounting periods and maker-checker close approval.
CREATE TABLE IF NOT EXISTS p634_period_close_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organisation_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
 period_id uuid NOT NULL REFERENCES p536_accounting_periods(id),
 status varchar(12) NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','APPROVED','REJECTED','STALE')),
 requested_by uuid NOT NULL REFERENCES users(id),
 reviewed_by uuid REFERENCES users(id),
 reviewed_at timestamptz,
 close_check_id uuid NOT NULL REFERENCES p578_period_close_checks(id),
 evidence_hash char(64) NOT NULL,
 snapshot jsonb NOT NULL,
 reason text NOT NULL,
 review_reason text,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((status='PENDING' AND reviewed_by IS NULL AND reviewed_at IS NULL) OR (status<>'PENDING' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_p634_pending_close_per_period
 ON p634_period_close_requests(organisation_id,period_id) WHERE status='PENDING';
CREATE INDEX IF NOT EXISTS idx_p634_close_requests_org_status
 ON p634_period_close_requests(organisation_id,status,created_at DESC);
CREATE TABLE IF NOT EXISTS p634_period_close_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organisation_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
 request_id uuid NOT NULL REFERENCES p634_period_close_requests(id), action varchar(16) NOT NULL CHECK(action IN ('REQUESTED','APPROVED','REJECTED','STALE')),
 actor_id uuid NOT NULL REFERENCES users(id), reason text NOT NULL, evidence jsonb NOT NULL DEFAULT '{}'::jsonb, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE OR REPLACE FUNCTION p634_prevent_close_evidence_mutation() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'P634 period close evidence is append-only'; END; $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_p634_close_events_immutable ON p634_period_close_events;
CREATE TRIGGER trg_p634_close_events_immutable BEFORE UPDATE OR DELETE ON p634_period_close_events FOR EACH ROW EXECUTE FUNCTION p634_prevent_close_evidence_mutation();
CREATE OR REPLACE FUNCTION p634_prevent_overlapping_periods() RETURNS trigger AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM p536_accounting_periods p WHERE p.organisation_id=NEW.organisation_id AND p.id<>COALESCE(NEW.id,'00000000-0000-0000-0000-000000000000'::uuid)
   AND daterange(p.starts_on,p.ends_on,'[]') && daterange(NEW.starts_on,NEW.ends_on,'[]')) THEN
   RAISE EXCEPTION 'Accounting periods cannot overlap' USING ERRCODE='23P01';
 END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_p634_no_overlapping_periods ON p536_accounting_periods;
CREATE TRIGGER trg_p634_no_overlapping_periods BEFORE INSERT OR UPDATE OF organisation_id,starts_on,ends_on ON p536_accounting_periods FOR EACH ROW EXECUTE FUNCTION p634_prevent_overlapping_periods();
-- Every journal must have at least two lines and be balanced at the moment it transitions to POSTED.
CREATE OR REPLACE FUNCTION p634_validate_journal_posting() RETURNS trigger AS $$
DECLARE line_count integer; d numeric(18,2); c numeric(18,2);
BEGIN
 IF NEW.status='POSTED' AND (TG_OP='INSERT' OR OLD.status IS DISTINCT FROM 'POSTED') THEN
  SELECT COUNT(*),COALESCE(SUM(debit),0),COALESCE(SUM(credit),0) INTO line_count,d,c FROM finance_journal_lines WHERE journal_id=NEW.id AND organisation_id=NEW.organisation_id;
  IF line_count<2 OR d<=0 OR d<>c THEN RAISE EXCEPTION 'P634 journal posting requires at least two balanced non-zero lines'; END IF;
  IF EXISTS(SELECT 1 FROM finance_journal_lines l LEFT JOIN finance_accounts a ON a.id=l.account_id AND a.organisation_id=l.organisation_id WHERE l.journal_id=NEW.id AND (a.id IS NULL OR a.is_active=false OR a.is_postable=false)) THEN
   RAISE EXCEPTION 'P634 journal contains an inactive or non-postable account';
  END IF;
  IF EXISTS(SELECT 1 FROM p536_accounting_periods p WHERE p.organisation_id=NEW.organisation_id AND NEW.journal_date BETWEEN p.starts_on AND p.ends_on AND p.status<>'OPEN') THEN
   RAISE EXCEPTION 'P634 journal date belongs to a closed accounting period';
  END IF;
 END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_p634_validate_journal_posting ON finance_journals;
CREATE TRIGGER trg_p634_validate_journal_posting BEFORE INSERT OR UPDATE OF status ON finance_journals FOR EACH ROW EXECUTE FUNCTION p634_validate_journal_posting();
CREATE TABLE IF NOT EXISTS p634_manual_journal_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organisation_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
 idempotency_key varchar(120) NOT NULL, request_fingerprint char(64) NOT NULL,
 journal_id uuid NOT NULL REFERENCES finance_journals(id), created_by uuid REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organisation_id,idempotency_key), UNIQUE(organisation_id,journal_id)
);
CREATE OR REPLACE FUNCTION p634_prevent_manual_journal_request_mutation() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'P634 manual journal idempotency evidence is immutable'; END; $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_p634_manual_journal_request_immutable ON p634_manual_journal_requests;
CREATE TRIGGER trg_p634_manual_journal_request_immutable BEFORE UPDATE OR DELETE ON p634_manual_journal_requests FOR EACH ROW EXECUTE FUNCTION p634_prevent_manual_journal_request_mutation();
CREATE OR REPLACE FUNCTION p634_guard_close_request_mutation() RETURNS trigger AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'P634 close requests cannot be deleted'; END IF;
 IF NEW.organisation_id IS DISTINCT FROM OLD.organisation_id OR NEW.period_id IS DISTINCT FROM OLD.period_id OR
    NEW.requested_by IS DISTINCT FROM OLD.requested_by OR NEW.close_check_id IS DISTINCT FROM OLD.close_check_id OR
    NEW.evidence_hash IS DISTINCT FROM OLD.evidence_hash OR NEW.snapshot IS DISTINCT FROM OLD.snapshot OR
    NEW.reason IS DISTINCT FROM OLD.reason OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
   RAISE EXCEPTION 'P634 close request evidence is immutable';
 END IF;
 IF OLD.status<>'PENDING' OR NEW.status NOT IN ('APPROVED','REJECTED','STALE') OR NEW.reviewed_by IS NULL OR NEW.reviewed_at IS NULL THEN
   RAISE EXCEPTION 'P634 invalid close request transition';
 END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_p634_guard_close_request ON p634_period_close_requests;
CREATE TRIGGER trg_p634_guard_close_request BEFORE UPDATE OR DELETE ON p634_period_close_requests FOR EACH ROW EXECUTE FUNCTION p634_guard_close_request_mutation();
CREATE OR REPLACE FUNCTION p634_prevent_period_reopen() RETURNS trigger AS $$
BEGIN
 IF OLD.status IN ('CLOSED','LOCKED') AND NEW.status IS DISTINCT FROM OLD.status THEN
  RAISE EXCEPTION 'P634 closed or locked periods cannot be reopened by direct update';
 END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_p634_prevent_period_reopen ON p536_accounting_periods;
CREATE TRIGGER trg_p634_prevent_period_reopen BEFORE UPDATE OF status ON p536_accounting_periods FOR EACH ROW EXECUTE FUNCTION p634_prevent_period_reopen();
