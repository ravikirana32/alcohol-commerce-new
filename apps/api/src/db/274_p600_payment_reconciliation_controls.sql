-- P600: auditable bank settlement matching attempts and chargeback state history.
ALTER TABLE p577_bank_statement_lines
  ADD COLUMN IF NOT EXISTS variance_amount NUMERIC(14,2),
  ADD COLUMN IF NOT EXISTS variance_reason TEXT,
  ADD COLUMN IF NOT EXISTS matched_by UUID REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS matched_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS p600_bank_reconciliation_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  outlet_id UUID NOT NULL REFERENCES outlets(id),
  bank_statement_line_id UUID NOT NULL REFERENCES p577_bank_statement_lines(id) ON DELETE RESTRICT,
  settlement_batch_id UUID NOT NULL REFERENCES p535_settlement_batches(id) ON DELETE RESTRICT,
  bank_amount NUMERIC(14,2) NOT NULL,
  settlement_net_amount NUMERIC(14,2) NOT NULL,
  bank_currency CHAR(3) NOT NULL,
  settlement_currency CHAR(3) NOT NULL,
  variance_amount NUMERIC(14,2) NOT NULL,
  result TEXT NOT NULL CHECK (result IN ('MATCHED','VARIANCE','REJECTED')),
  reason TEXT,
  attempted_by UUID REFERENCES users(id),
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_p600_bank_match_attempt_line
  ON p600_bank_reconciliation_attempts (organisation_id, bank_statement_line_id, attempted_at DESC);

CREATE TABLE IF NOT EXISTS p600_chargeback_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  chargeback_case_id UUID NOT NULL REFERENCES p577_chargeback_cases(id) ON DELETE RESTRICT,
  from_status TEXT,
  to_status TEXT NOT NULL CHECK (to_status IN ('OPEN','EVIDENCE_SUBMITTED','WON','LOST','CLOSED')),
  evidence_reference TEXT,
  actor_id UUID REFERENCES users(id),
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_p600_chargeback_events_case
  ON p600_chargeback_events (organisation_id, chargeback_case_id, created_at);

CREATE OR REPLACE FUNCTION p600_reject_chargeback_event_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'P600 chargeback event history is append-only';
END;
$$;

DROP TRIGGER IF EXISTS trg_p600_chargeback_events_immutable ON p600_chargeback_events;
CREATE TRIGGER trg_p600_chargeback_events_immutable
BEFORE UPDATE OR DELETE ON p600_chargeback_events
FOR EACH ROW EXECUTE FUNCTION p600_reject_chargeback_event_mutation();

COMMENT ON TABLE p600_bank_reconciliation_attempts IS
  'Immutable evidence of each bank statement line to settlement batch matching attempt.';
COMMENT ON TABLE p600_chargeback_events IS
  'Append-only history of chargeback lifecycle transitions and evidence references.';

CREATE OR REPLACE FUNCTION p600_reject_bank_attempt_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'P600 bank reconciliation attempts are append-only';
END;
$$;

DROP TRIGGER IF EXISTS trg_p600_bank_attempts_immutable ON p600_bank_reconciliation_attempts;
CREATE TRIGGER trg_p600_bank_attempts_immutable
BEFORE UPDATE OR DELETE ON p600_bank_reconciliation_attempts
FOR EACH ROW EXECUTE FUNCTION p600_reject_bank_attempt_mutation();
