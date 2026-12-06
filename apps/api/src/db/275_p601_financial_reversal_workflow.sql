-- P601: maker-checker journal reversal workflow and immutable decision evidence.
CREATE UNIQUE INDEX IF NOT EXISTS uq_p536_reversal_journal
  ON p536_reversal_requests(organisation_id, reversal_journal_id)
  WHERE reversal_journal_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS p601_reversal_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  reversal_request_id uuid NOT NULL REFERENCES p536_reversal_requests(id),
  action varchar(16) NOT NULL CHECK (action IN ('REQUESTED','APPROVED','REJECTED')),
  actor_id uuid NOT NULL REFERENCES users(id),
  reason text NOT NULL,
  reversal_journal_id uuid REFERENCES finance_journals(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_p601_reversal_events_request
  ON p601_reversal_events(organisation_id,reversal_request_id,created_at);

CREATE OR REPLACE FUNCTION p601_prevent_reversal_event_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'P601 reversal decision evidence is append-only';
END; $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_p601_reversal_events_immutable ON p601_reversal_events;
CREATE TRIGGER trg_p601_reversal_events_immutable
  BEFORE UPDATE OR DELETE ON p601_reversal_events
  FOR EACH ROW EXECUTE FUNCTION p601_prevent_reversal_event_mutation();

INSERT INTO role_permissions(role_code,permission_code) VALUES
 ('RETAIL_OWNER','finance:reverse:approve'),
 ('BAR_OWNER','finance:reverse:approve')
ON CONFLICT DO NOTHING;
