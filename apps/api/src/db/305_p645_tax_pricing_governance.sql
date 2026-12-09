-- P645: preserve reviewer evidence for source-backed tax configuration decisions.
ALTER TABLE tax_rule_packs
  ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS review_notes TEXT;

ALTER TABLE tax_product_profiles
  ADD COLUMN IF NOT EXISTS review_notes TEXT;

ALTER TABLE outlet_tax_prices
  ADD COLUMN IF NOT EXISTS review_notes TEXT;

CREATE INDEX IF NOT EXISTS idx_tax_rule_pack_audit_created
  ON tax_rule_pack_audit(rule_pack_id, created_at DESC);

CREATE OR REPLACE FUNCTION p645_reject_tax_rule_audit_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Tax rule pack audit is append-only';
END;
$$;

DROP TRIGGER IF EXISTS p645_tax_rule_pack_audit_immutable ON tax_rule_pack_audit;
CREATE TRIGGER p645_tax_rule_pack_audit_immutable
  BEFORE UPDATE OR DELETE ON tax_rule_pack_audit
  FOR EACH ROW EXECUTE FUNCTION p645_reject_tax_rule_audit_mutation();

COMMENT ON COLUMN tax_rule_packs.review_notes IS 'Required rationale entered by the independent reviewer.';
COMMENT ON COLUMN tax_product_profiles.review_notes IS 'Required rationale entered by the independent product-profile reviewer.';
COMMENT ON COLUMN outlet_tax_prices.review_notes IS 'Required rationale entered by the independent price reviewer.';
