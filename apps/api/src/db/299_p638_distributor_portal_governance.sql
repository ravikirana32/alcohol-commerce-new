-- P638: dedicated distributor portal profile governance, territory assignment evidence and operational audit.
ALTER TABLE distributor_profiles
  ADD COLUMN IF NOT EXISTS public_name TEXT,
  ADD COLUMN IF NOT EXISTS gstin TEXT,
  ADD COLUMN IF NOT EXISTS contact_email TEXT,
  ADD COLUMN IF NOT EXISTS contact_phone TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE distributor_outlet_assignments
  ADD COLUMN IF NOT EXISTS assigned_by UUID REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS assignment_note TEXT,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_p638_distributor_assignment_status
  ON distributor_outlet_assignments(distributor_org_id,status,outlet_id);

CREATE TABLE IF NOT EXISTS distributor_profile_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES organisations(id),
  decision TEXT NOT NULL CHECK (decision IN ('VERIFIED','REJECTED')),
  review_reference TEXT NOT NULL CHECK (length(trim(review_reference)) >= 4),
  review_note TEXT NOT NULL CHECK (length(trim(review_note)) >= 3),
  reviewer_user_id UUID NOT NULL REFERENCES users(id),
  reviewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_p638_distributor_profile_reviews_org
  ON distributor_profile_reviews(organisation_id,reviewed_at DESC);

CREATE TABLE IF NOT EXISTS distributor_portal_audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES organisations(id),
  actor_user_id UUID NOT NULL REFERENCES users(id),
  event_type TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_p638_distributor_audit_org_created
  ON distributor_portal_audit_events(organisation_id,created_at DESC);

CREATE OR REPLACE FUNCTION prevent_p638_distributor_evidence_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'P638 distributor review/audit evidence is append-only';
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_p638_distributor_profile_review_immutable ON distributor_profile_reviews;
CREATE TRIGGER trg_p638_distributor_profile_review_immutable
  BEFORE UPDATE OR DELETE ON distributor_profile_reviews
  FOR EACH ROW EXECUTE FUNCTION prevent_p638_distributor_evidence_mutation();
DROP TRIGGER IF EXISTS trg_p638_distributor_audit_immutable ON distributor_portal_audit_events;
CREATE TRIGGER trg_p638_distributor_audit_immutable
  BEFORE UPDATE OR DELETE ON distributor_portal_audit_events
  FOR EACH ROW EXECUTE FUNCTION prevent_p638_distributor_evidence_mutation();

INSERT INTO role_permissions(role_code,permission_code) VALUES
 ('DISTRIBUTOR_ADMIN','distributor:read'),('DISTRIBUTOR_ADMIN','distributor:manage'),
 ('DISTRIBUTOR_ADMIN','distribution:manage'),('SALES_REP','distributor:read'),
 ('PLATFORM_ADMIN','distributor:review')
ON CONFLICT DO NOTHING;
