-- P639: tenant-scoped CRM, consent, loyalty and legally gated consumer discovery.
ALTER TABLE customers ADD COLUMN IF NOT EXISTS preferences JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS marketing_profile JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE customer_consents ADD COLUMN IF NOT EXISTS consent_source TEXT NOT NULL DEFAULT 'STAFF_CAPTURED';
ALTER TABLE customer_consents ADD COLUMN IF NOT EXISTS evidence_reference TEXT;
CREATE INDEX IF NOT EXISTS idx_customer_consents_effective ON customer_consents(organisation_id,customer_id,purpose,captured_at DESC);
CREATE INDEX IF NOT EXISTS idx_customers_org_created ON customers(organisation_id,created_at DESC);

CREATE TABLE IF NOT EXISTS loyalty_point_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 organisation_id UUID NOT NULL REFERENCES organisations(id),
 loyalty_account_id UUID NOT NULL REFERENCES loyalty_accounts(id),
 customer_id UUID NOT NULL REFERENCES customers(id),
 event_type TEXT NOT NULL CHECK(event_type IN ('EARN','REDEEM','EXPIRE','REFUND_REVERSAL','MANUAL_ADJUSTMENT')),
 points_delta BIGINT NOT NULL CHECK(points_delta <> 0),
 source_type TEXT NOT NULL,
 source_reference TEXT NOT NULL,
 idempotency_key TEXT NOT NULL,
 expires_at TIMESTAMPTZ,
 actor_user_id UUID REFERENCES users(id),
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 UNIQUE(organisation_id,idempotency_key),
 UNIQUE(organisation_id,source_type,source_reference,event_type)
);
CREATE INDEX IF NOT EXISTS idx_loyalty_events_account_created ON loyalty_point_events(organisation_id,loyalty_account_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_loyalty_events_expiry ON loyalty_point_events(organisation_id,expires_at) WHERE expires_at IS NOT NULL;

ALTER TABLE privacy_requests ADD COLUMN IF NOT EXISTS organisation_id UUID REFERENCES organisations(id);
ALTER TABLE privacy_requests ADD COLUMN IF NOT EXISTS customer_id UUID REFERENCES customers(id);
ALTER TABLE privacy_requests ADD COLUMN IF NOT EXISTS requester_email TEXT;
ALTER TABLE privacy_requests ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;
ALTER TABLE privacy_requests ADD COLUMN IF NOT EXISTS resolution_note TEXT;
CREATE INDEX IF NOT EXISTS idx_privacy_requests_org_status ON privacy_requests(organisation_id,status,created_at DESC);

ALTER TABLE customer_segments ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE customer_segments ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES users(id);
CREATE INDEX IF NOT EXISTS idx_customer_segments_org_active ON customer_segments(organisation_id,active);

-- Consent and points evidence are append-only; corrections require compensating events.
CREATE OR REPLACE FUNCTION p639_reject_evidence_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'P639 evidence is append-only; insert a compensating record'; END; $$;
DROP TRIGGER IF EXISTS trg_p639_consent_immutable ON customer_consents;
CREATE TRIGGER trg_p639_consent_immutable BEFORE UPDATE OR DELETE ON customer_consents FOR EACH ROW EXECUTE FUNCTION p639_reject_evidence_mutation();
DROP TRIGGER IF EXISTS trg_p639_loyalty_event_immutable ON loyalty_point_events;
CREATE TRIGGER trg_p639_loyalty_event_immutable BEFORE UPDATE OR DELETE ON loyalty_point_events FOR EACH ROW EXECUTE FUNCTION p639_reject_evidence_mutation();
ALTER TABLE retail_sales ADD COLUMN IF NOT EXISTS customer_id UUID REFERENCES customers(id);
CREATE INDEX IF NOT EXISTS idx_retail_sales_customer ON retail_sales(organisation_id,customer_id,sold_at DESC) WHERE customer_id IS NOT NULL;

-- Composite ownership keys prevent cross-organisation references even if a route regresses.
CREATE UNIQUE INDEX IF NOT EXISTS uq_p639_customers_org_id ON customers(organisation_id,id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_p639_loyalty_accounts_org_id ON loyalty_accounts(organisation_id,id);
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='fk_p639_consent_customer_org') THEN
  ALTER TABLE customer_consents ADD CONSTRAINT fk_p639_consent_customer_org FOREIGN KEY(organisation_id,customer_id) REFERENCES customers(organisation_id,id);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='fk_p639_loyalty_event_account_org') THEN
  ALTER TABLE loyalty_point_events ADD CONSTRAINT fk_p639_loyalty_event_account_org FOREIGN KEY(organisation_id,loyalty_account_id) REFERENCES loyalty_accounts(organisation_id,id);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='fk_p639_loyalty_event_customer_org') THEN
  ALTER TABLE loyalty_point_events ADD CONSTRAINT fk_p639_loyalty_event_customer_org FOREIGN KEY(organisation_id,customer_id) REFERENCES customers(organisation_id,id);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='fk_p639_privacy_customer_org') THEN
  ALTER TABLE privacy_requests ADD CONSTRAINT fk_p639_privacy_customer_org FOREIGN KEY(organisation_id,customer_id) REFERENCES customers(organisation_id,id);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='fk_p639_sale_customer_org') THEN
  ALTER TABLE retail_sales ADD CONSTRAINT fk_p639_sale_customer_org FOREIGN KEY(organisation_id,customer_id) REFERENCES customers(organisation_id,id);
 END IF;
END $$;

ALTER TABLE customer_consents ADD COLUMN IF NOT EXISTS captured_by UUID REFERENCES users(id);
ALTER TABLE privacy_requests ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES users(id);
CREATE TABLE IF NOT EXISTS customer_profile_audit (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 organisation_id UUID NOT NULL REFERENCES organisations(id),
 customer_id UUID NOT NULL REFERENCES customers(id),
 actor_user_id UUID REFERENCES users(id),
 action TEXT NOT NULL CHECK(action IN ('CREATED','UPDATED')),
 before_state JSONB,
 after_state JSONB NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_customer_profile_audit_customer ON customer_profile_audit(organisation_id,customer_id,created_at DESC);
DROP TRIGGER IF EXISTS trg_p639_customer_profile_audit_immutable ON customer_profile_audit;
CREATE TRIGGER trg_p639_customer_profile_audit_immutable BEFORE UPDATE OR DELETE ON customer_profile_audit FOR EACH ROW EXECUTE FUNCTION p639_reject_evidence_mutation();

CREATE UNIQUE INDEX IF NOT EXISTS uq_p639_retail_sales_org_id ON retail_sales(organisation_id,id);
CREATE TABLE IF NOT EXISTS customer_sale_link_audit (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 organisation_id UUID NOT NULL REFERENCES organisations(id),
 sale_id UUID NOT NULL REFERENCES retail_sales(id),
 previous_customer_id UUID REFERENCES customers(id),
 new_customer_id UUID REFERENCES customers(id),
 actor_user_id UUID REFERENCES users(id),
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_customer_sale_link_audit_sale ON customer_sale_link_audit(organisation_id,sale_id,created_at DESC);
DROP TRIGGER IF EXISTS trg_p639_customer_sale_link_audit_immutable ON customer_sale_link_audit;
CREATE TRIGGER trg_p639_customer_sale_link_audit_immutable BEFORE UPDATE OR DELETE ON customer_sale_link_audit FOR EACH ROW EXECUTE FUNCTION p639_reject_evidence_mutation();
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='fk_p639_customer_profile_audit_org') THEN
  ALTER TABLE customer_profile_audit ADD CONSTRAINT fk_p639_customer_profile_audit_org FOREIGN KEY(organisation_id,customer_id) REFERENCES customers(organisation_id,id);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='fk_p639_sale_link_audit_org') THEN
  ALTER TABLE customer_sale_link_audit ADD CONSTRAINT fk_p639_sale_link_audit_org FOREIGN KEY(organisation_id,sale_id) REFERENCES retail_sales(organisation_id,id);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='fk_p639_sale_link_previous_customer_org') THEN
  ALTER TABLE customer_sale_link_audit ADD CONSTRAINT fk_p639_sale_link_previous_customer_org FOREIGN KEY(organisation_id,previous_customer_id) REFERENCES customers(organisation_id,id);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='fk_p639_sale_link_new_customer_org') THEN
  ALTER TABLE customer_sale_link_audit ADD CONSTRAINT fk_p639_sale_link_new_customer_org FOREIGN KEY(organisation_id,new_customer_id) REFERENCES customers(organisation_id,id);
 END IF;
END $$;
