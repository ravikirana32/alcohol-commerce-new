-- P627: auditable SaaS tenant lifecycle and commercial entitlements.
-- Billing collection and regulated activity activation remain separately gated.
ALTER TABLE subscription_plans
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS currency CHAR(3) NOT NULL DEFAULT 'INR',
  ADD COLUMN IF NOT EXISTS billing_interval TEXT NOT NULL DEFAULT 'MONTHLY',
  ADD COLUMN IF NOT EXISTS amount_minor BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS limits JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE tenant_subscriptions
  ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS platform_tenant_lifecycle_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES organisations(id),
  actor_user_id UUID NOT NULL REFERENCES users(id),
  event_type TEXT NOT NULL CHECK (event_type IN ('TENANT_PROVISIONED','TENANT_ACTIVATED','TENANT_SUSPENDED','TENANT_REACTIVATED','TENANT_CLOSED','SUBSCRIPTION_ASSIGNED','SUBSCRIPTION_CHANGED')),
  reason TEXT NOT NULL,
  before_state JSONB NOT NULL DEFAULT '{}'::jsonb,
  after_state JSONB NOT NULL DEFAULT '{}'::jsonb,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_platform_tenant_events_org_time
  ON platform_tenant_lifecycle_events(organisation_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_tenant_subscriptions_org_status
  ON tenant_subscriptions(organisation_id, status, starts_at DESC);
CREATE INDEX IF NOT EXISTS idx_subscription_plans_active
  ON subscription_plans(active, plan_code);
