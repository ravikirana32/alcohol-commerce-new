-- P644: standalone Platform Admin controls; no external mail or payment provider.

ALTER TABLE saas_billing_invoices
  ADD COLUMN IF NOT EXISTS plan_id UUID REFERENCES subscription_plans(id),
  ADD COLUMN IF NOT EXISTS subscription_id UUID REFERENCES tenant_subscriptions(id),
  ADD COLUMN IF NOT EXISTS amount_minor BIGINT,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS due_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_saas_billing_invoices_org_status
  ON saas_billing_invoices(organisation_id, status, issued_at DESC);

CREATE TABLE IF NOT EXISTS platform_manual_payment_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES organisations(id),
  invoice_id UUID NOT NULL REFERENCES saas_billing_invoices(id),
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  currency CHAR(3) NOT NULL,
  external_reference TEXT NOT NULL,
  evidence_note TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING_REVIEW'
    CHECK (status IN ('PENDING_REVIEW','ACCEPTED','REJECTED')),
  recorded_by UUID NOT NULL REFERENCES users(id),
  reviewed_by UUID REFERENCES users(id),
  review_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_manual_payment_evidence_invoice
  ON platform_manual_payment_evidence(organisation_id, invoice_id, created_at DESC);

CREATE TABLE IF NOT EXISTS platform_support_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES organisations(id),
  case_number TEXT NOT NULL UNIQUE,
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'NORMAL'
    CHECK (priority IN ('LOW','NORMAL','HIGH','URGENT')),
  status TEXT NOT NULL DEFAULT 'OPEN'
    CHECK (status IN ('OPEN','IN_PROGRESS','WAITING_ON_TENANT','RESOLVED','CLOSED')),
  resolution TEXT,
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_platform_support_cases_status
  ON platform_support_cases(status, priority, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_platform_support_cases_org
  ON platform_support_cases(organisation_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS platform_support_case_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES platform_support_cases(id) ON DELETE CASCADE,
  actor_user_id UUID NOT NULL REFERENCES users(id),
  note TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_platform_support_case_notes_case
  ON platform_support_case_notes(case_id, created_at);

CREATE OR REPLACE FUNCTION enforce_platform_plan_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  tenant_id UUID;
  limit_key TEXT;
  plan_limit INTEGER;
  current_usage BIGINT;
BEGIN
  tenant_id := NEW.organisation_id;
  limit_key := CASE TG_TABLE_NAME
    WHEN 'outlets' THEN 'outlets'
    WHEN 'organisation_memberships' THEN 'members'
    WHEN 'organisation_invitations' THEN 'members'
    WHEN 'products' THEN 'products'
    WHEN 'product_variants' THEN 'product_variants'
    ELSE NULL
  END;

  IF limit_key IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.organisation_id IS NOT DISTINCT FROM OLD.organisation_id THEN
      IF TG_TABLE_NAME = 'outlets' THEN
        IF NEW.status = OLD.status OR NEW.status = 'CLOSED' OR OLD.status <> 'CLOSED' THEN RETURN NEW; END IF;
      ELSIF TG_TABLE_NAME IN ('products','product_variants') THEN
        IF NEW.status = OLD.status OR NEW.status = 'ARCHIVED' THEN RETURN NEW; END IF;
      ELSIF TG_TABLE_NAME = 'organisation_memberships' THEN
        IF NEW.status = OLD.status OR OLD.status <> 'REVOKED' THEN RETURN NEW; END IF;
      ELSE
        RETURN NEW;
      END IF;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'outlets' AND NEW.status = 'CLOSED' THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'products' AND NEW.status = 'ARCHIVED' THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'product_variants' AND NEW.status = 'ARCHIVED' THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'organisation_memberships' AND NEW.status = 'REVOKED' THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'organisation_invitations' AND NEW.status <> 'PENDING' THEN RETURN NEW; END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(tenant_id::TEXT || ':plan-limit:' || limit_key, 0));

  SELECT CASE
      WHEN (p.limits ->> limit_key) ~ '^(0|[1-9][0-9]{0,8})$'
        THEN (p.limits ->> limit_key)::INTEGER
      ELSE NULL
    END
    INTO plan_limit
  FROM tenant_subscriptions s
  JOIN subscription_plans p ON p.id = s.plan_id
  WHERE s.organisation_id = tenant_id
  ORDER BY s.starts_at DESC,s.id DESC
  LIMIT 1;

  IF plan_limit IS NULL THEN RETURN NEW; END IF;

  CASE TG_TABLE_NAME
    WHEN 'outlets' THEN
      SELECT COUNT(*) INTO current_usage FROM outlets
      WHERE organisation_id = tenant_id AND status <> 'CLOSED';
    WHEN 'organisation_memberships' THEN
      SELECT COUNT(*) INTO current_usage FROM (
        SELECT LOWER(u.email) AS email
        FROM organisation_memberships m JOIN users u ON u.id = m.user_id
        WHERE m.organisation_id = tenant_id AND m.status <> 'REVOKED'
        UNION
        SELECT LOWER(i.email) AS email
        FROM organisation_invitations i
        WHERE i.organisation_id = tenant_id AND i.status = 'PENDING' AND i.expires_at > NOW()
          AND LOWER(i.email) <> (SELECT LOWER(email) FROM users WHERE id = NEW.user_id)
      ) member_seats;
    WHEN 'organisation_invitations' THEN
      SELECT COUNT(*) INTO current_usage FROM (
        SELECT LOWER(u.email) AS email
        FROM organisation_memberships m JOIN users u ON u.id = m.user_id
        WHERE m.organisation_id = tenant_id AND m.status <> 'REVOKED'
        UNION
        SELECT LOWER(i.email) AS email
        FROM organisation_invitations i
        WHERE i.organisation_id = tenant_id AND i.status = 'PENDING' AND i.expires_at > NOW()
      ) member_seats;
    WHEN 'products' THEN
      SELECT COUNT(*) INTO current_usage FROM products
      WHERE organisation_id = tenant_id AND status = 'ACTIVE';
    WHEN 'product_variants' THEN
      SELECT COUNT(*) INTO current_usage FROM product_variants
      WHERE organisation_id = tenant_id AND status = 'ACTIVE';
  END CASE;

  IF current_usage >= plan_limit THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'PLAN_LIMIT_EXCEEDED',
      DETAIL = json_build_object('limitKey', limit_key, 'limit', plan_limit, 'currentUsage', current_usage)::TEXT;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_plan_limit_outlets ON outlets;
CREATE TRIGGER trg_plan_limit_outlets
  BEFORE INSERT OR UPDATE OF organisation_id, status ON outlets
  FOR EACH ROW EXECUTE FUNCTION enforce_platform_plan_limit();

DROP TRIGGER IF EXISTS trg_plan_limit_memberships ON organisation_memberships;
CREATE TRIGGER trg_plan_limit_memberships
  BEFORE INSERT OR UPDATE OF organisation_id, status ON organisation_memberships
  FOR EACH ROW EXECUTE FUNCTION enforce_platform_plan_limit();

DROP TRIGGER IF EXISTS trg_plan_limit_invitations ON organisation_invitations;
CREATE TRIGGER trg_plan_limit_invitations
  BEFORE INSERT ON organisation_invitations
  FOR EACH ROW EXECUTE FUNCTION enforce_platform_plan_limit();

DROP TRIGGER IF EXISTS trg_plan_limit_products ON products;
CREATE TRIGGER trg_plan_limit_products
  BEFORE INSERT OR UPDATE OF organisation_id, status ON products
  FOR EACH ROW EXECUTE FUNCTION enforce_platform_plan_limit();

DROP TRIGGER IF EXISTS trg_plan_limit_variants ON product_variants;
CREATE TRIGGER trg_plan_limit_variants
  BEFORE INSERT OR UPDATE OF organisation_id, status ON product_variants
  FOR EACH ROW EXECUTE FUNCTION enforce_platform_plan_limit();
