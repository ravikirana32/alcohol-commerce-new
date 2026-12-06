-- P615: bind each durable comparison row to its exact canonical comparison payload.
ALTER TABLE p614_reconciliation_comparison_evidence
  ADD COLUMN IF NOT EXISTS comparison_fingerprint char(64);

-- Legacy P614 rows may have no persisted comparison payload. New P615 writes always
-- provide the fingerprint; keep the column nullable for forward-compatible history.
CREATE INDEX IF NOT EXISTS idx_p614_comparison_source_runs
  ON p614_reconciliation_comparison_evidence(organisation_id, phase_code, source_run_id, recheck_run_id);
