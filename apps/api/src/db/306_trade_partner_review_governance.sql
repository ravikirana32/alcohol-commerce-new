-- Trade partner profile review evidence and explicit rejection state.
ALTER TABLE trade_partner_profiles
  DROP CONSTRAINT IF EXISTS trade_partner_profiles_status_check;

ALTER TABLE trade_partner_profiles
  ADD CONSTRAINT trade_partner_profiles_status_check
  CHECK (status IN ('DRAFT','SUBMITTED','APPROVED','REJECTED','SUSPENDED'));

CREATE TABLE IF NOT EXISTS trade_partner_profile_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES organisations(id),
  decision TEXT NOT NULL CHECK (decision IN ('APPROVED','REJECTED')),
  review_reference TEXT NOT NULL CHECK (length(trim(review_reference)) >= 4),
  review_note TEXT NOT NULL CHECK (length(trim(review_note)) >= 3),
  reviewer_user_id UUID NOT NULL REFERENCES users(id),
  reviewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trade_partner_profile_reviews_org
  ON trade_partner_profile_reviews(organisation_id,reviewed_at DESC);

CREATE OR REPLACE FUNCTION prevent_trade_partner_review_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Trade partner profile review evidence is append-only';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_trade_partner_profile_review_immutable ON trade_partner_profile_reviews;
CREATE TRIGGER trg_trade_partner_profile_review_immutable
  BEFORE UPDATE OR DELETE ON trade_partner_profile_reviews
  FOR EACH ROW EXECUTE FUNCTION prevent_trade_partner_review_mutation();
