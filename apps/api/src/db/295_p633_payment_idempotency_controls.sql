-- P633: idempotent tender allocation and settlement import integrity.
-- This migration adds evidence only; it never dispatches provider capture/refunds.
ALTER TABLE p535_tender_allocations
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
  ADD COLUMN IF NOT EXISTS request_fingerprint CHAR(64);

CREATE UNIQUE INDEX IF NOT EXISTS uq_p633_tender_idempotency
  ON p535_tender_allocations(organisation_id,idempotency_key)
  WHERE idempotency_key IS NOT NULL;

ALTER TABLE p535_settlement_batches
  ADD COLUMN IF NOT EXISTS import_fingerprint CHAR(64);

COMMENT ON COLUMN p535_tender_allocations.idempotency_key IS
  'Client retry key scoped to organisation; immutable after initial tender registration.';
COMMENT ON COLUMN p535_tender_allocations.request_fingerprint IS
  'SHA-256 fingerprint of normalized tender registration request; detects key reuse with different content.';
COMMENT ON COLUMN p535_settlement_batches.import_fingerprint IS
  'SHA-256 fingerprint of normalized settlement header and item rows; exact imports are idempotent.';

CREATE OR REPLACE FUNCTION p633_guard_tender_idempotency_evidence()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.idempotency_key IS NOT NULL AND
     (NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key OR
      NEW.request_fingerprint IS DISTINCT FROM OLD.request_fingerprint) THEN
    RAISE EXCEPTION 'P633 tender idempotency evidence is immutable';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_p633_tender_idempotency_immutable ON p535_tender_allocations;
CREATE TRIGGER trg_p633_tender_idempotency_immutable
BEFORE UPDATE ON p535_tender_allocations
FOR EACH ROW EXECUTE FUNCTION p633_guard_tender_idempotency_evidence();
