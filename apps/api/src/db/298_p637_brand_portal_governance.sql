-- P637: dedicated brand portal governance, campaign review and partner claims.
ALTER TABLE brand_campaigns ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE brand_profiles
  ADD COLUMN IF NOT EXISTS tagline TEXT,
  ADD COLUMN IF NOT EXISTS contact_email TEXT,
  ADD COLUMN IF NOT EXISTS contact_phone TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS brand_campaign_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES brand_campaigns(id),
  organisation_id UUID NOT NULL REFERENCES organisations(id),
  decision TEXT NOT NULL CHECK (decision IN ('APPROVED','REJECTED','PAUSED')),
  review_reference TEXT NOT NULL CHECK (length(trim(review_reference)) >= 4),
  legal_approval_reference TEXT,
  reviewer_user_id UUID NOT NULL REFERENCES users(id),
  reviewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (decision <> 'APPROVED' OR (legal_approval_reference IS NOT NULL AND length(trim(legal_approval_reference)) >= 4))
);
CREATE INDEX IF NOT EXISTS idx_brand_campaign_reviews_campaign ON brand_campaign_reviews(campaign_id, reviewed_at DESC);

CREATE TABLE IF NOT EXISTS brand_campaign_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES brand_campaigns(id),
  brand_organisation_id UUID NOT NULL REFERENCES organisations(id),
  outlet_id UUID NOT NULL REFERENCES outlets(id),
  outlet_organisation_id UUID NOT NULL REFERENCES organisations(id),
  claim_reference TEXT NOT NULL,
  requested_benefit NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (requested_benefit >= 0),
  currency_code CHAR(3) NOT NULL DEFAULT 'INR' CHECK (currency_code ~ '^[A-Z]{3}$'),
  evidence JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(evidence) = 'array'),
  status TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK (status IN ('SUBMITTED','APPROVED','REJECTED')),
  submitted_by UUID NOT NULL REFERENCES users(id),
  reviewed_by UUID REFERENCES users(id),
  review_note TEXT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  UNIQUE(campaign_id, outlet_id, claim_reference)
);
CREATE INDEX IF NOT EXISTS idx_brand_campaign_claims_brand ON brand_campaign_claims(brand_organisation_id,status,submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_brand_campaign_claims_outlet ON brand_campaign_claims(outlet_organisation_id,status,submitted_at DESC);

CREATE TABLE IF NOT EXISTS brand_portal_audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES organisations(id),
  actor_user_id UUID NOT NULL REFERENCES users(id),
  event_type TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_brand_portal_audit_org_created ON brand_portal_audit_events(organisation_id,created_at DESC);

-- The claims workflow is evidence/review only; it never creates a payable or payout.
INSERT INTO role_permissions(role_code,permission_code) VALUES
 ('BRAND_ADMIN','brand:manage'),('BRAND_ADMIN','brand:read'),
 ('BRAND_ANALYST','brand:read'),('BRAND_ANALYST','brand:analytics:read'),
 ('RETAIL_OWNER','brand:claim'),('RETAIL_MANAGER','brand:claim'),
 ('BAR_OWNER','brand:claim'),('BAR_MANAGER','brand:claim'),
 ('PLATFORM_ADMIN','brand:review')
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS brand_profile_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES organisations(id),
  decision TEXT NOT NULL CHECK (decision IN ('VERIFIED','REJECTED')),
  review_reference TEXT NOT NULL CHECK (length(trim(review_reference)) >= 4),
  reviewer_user_id UUID NOT NULL REFERENCES users(id),
  reviewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_brand_profile_reviews_org ON brand_profile_reviews(organisation_id,reviewed_at DESC);

CREATE OR REPLACE FUNCTION prevent_p637_append_only_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'P637 audit/review evidence is append-only';
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_p637_brand_portal_audit_immutable ON brand_portal_audit_events;
CREATE TRIGGER trg_p637_brand_portal_audit_immutable BEFORE UPDATE OR DELETE ON brand_portal_audit_events
FOR EACH ROW EXECUTE FUNCTION prevent_p637_append_only_mutation();
DROP TRIGGER IF EXISTS trg_p637_brand_campaign_review_immutable ON brand_campaign_reviews;
CREATE TRIGGER trg_p637_brand_campaign_review_immutable BEFORE UPDATE OR DELETE ON brand_campaign_reviews
FOR EACH ROW EXECUTE FUNCTION prevent_p637_append_only_mutation();
DROP TRIGGER IF EXISTS trg_p637_brand_profile_review_immutable ON brand_profile_reviews;
CREATE TRIGGER trg_p637_brand_profile_review_immutable BEFORE UPDATE OR DELETE ON brand_profile_reviews
FOR EACH ROW EXECUTE FUNCTION prevent_p637_append_only_mutation();


CREATE TABLE IF NOT EXISTS brand_campaign_claim_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id UUID NOT NULL REFERENCES brand_campaign_claims(id),
  brand_organisation_id UUID NOT NULL REFERENCES organisations(id),
  decision TEXT NOT NULL CHECK (decision IN ('APPROVED','REJECTED')),
  review_note TEXT NOT NULL CHECK (length(trim(review_note)) >= 3),
  reviewer_user_id UUID NOT NULL REFERENCES users(id),
  reviewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_brand_claim_reviews_claim ON brand_campaign_claim_reviews(claim_id,reviewed_at DESC);
DROP TRIGGER IF EXISTS trg_p637_brand_claim_review_immutable ON brand_campaign_claim_reviews;
CREATE TRIGGER trg_p637_brand_claim_review_immutable BEFORE UPDATE OR DELETE ON brand_campaign_claim_reviews
FOR EACH ROW EXECUTE FUNCTION prevent_p637_append_only_mutation();

CREATE OR REPLACE FUNCTION protect_p637_brand_claim_evidence() RETURNS trigger AS $$
BEGIN
  IF NEW.campaign_id <> OLD.campaign_id OR NEW.brand_organisation_id <> OLD.brand_organisation_id
    OR NEW.outlet_id <> OLD.outlet_id OR NEW.outlet_organisation_id <> OLD.outlet_organisation_id
    OR NEW.claim_reference <> OLD.claim_reference OR NEW.requested_benefit <> OLD.requested_benefit
    OR NEW.currency_code <> OLD.currency_code OR NEW.evidence <> OLD.evidence OR NEW.submitted_by <> OLD.submitted_by
    OR NEW.submitted_at <> OLD.submitted_at THEN
    RAISE EXCEPTION 'P637 campaign claim evidence is immutable';
  END IF;
  IF OLD.status <> 'SUBMITTED' OR NEW.status NOT IN ('APPROVED','REJECTED') THEN
    RAISE EXCEPTION 'P637 campaign claim review transition is invalid';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_p637_brand_claim_evidence_immutable ON brand_campaign_claims;
CREATE TRIGGER trg_p637_brand_claim_evidence_immutable BEFORE UPDATE ON brand_campaign_claims
FOR EACH ROW EXECUTE FUNCTION protect_p637_brand_claim_evidence();
