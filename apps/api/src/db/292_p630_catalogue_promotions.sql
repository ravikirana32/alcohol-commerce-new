-- P630: governed promotion rules. Evaluation is preview-only in this phase;
-- checkout redemption/posting remains disabled until P633/P642 acceptance.
CREATE TABLE IF NOT EXISTS catalogue_promotions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  outlet_id UUID REFERENCES outlets(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','ACTIVE','PAUSED','ARCHIVED')),
  discount_type TEXT NOT NULL CHECK (discount_type IN ('PERCENT','FIXED')),
  discount_value NUMERIC(14,2) NOT NULL CHECK (discount_value > 0),
  max_discount_minor BIGINT CHECK (max_discount_minor IS NULL OR max_discount_minor >= 0),
  min_subtotal_minor BIGINT NOT NULL DEFAULT 0 CHECK (min_subtotal_minor >= 0),
  channel TEXT NOT NULL DEFAULT 'ALL' CHECK (channel IN ('ALL','RETAIL','BAR_BOTTLE','BAR_PACKAGED','BAR_PEG')),
  eligible_product_ids UUID[] NOT NULL DEFAULT '{}',
  eligible_category_ids UUID[] NOT NULL DEFAULT '{}',
  days_of_week SMALLINT[] NOT NULL DEFAULT '{}',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  max_redemptions INTEGER CHECK (max_redemptions IS NULL OR max_redemptions > 0),
  redemption_count INTEGER NOT NULL DEFAULT 0 CHECK (redemption_count >= 0),
  created_by UUID REFERENCES users(id),
  updated_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (ends_at > starts_at),
  CHECK (discount_type <> 'PERCENT' OR discount_value <= 10000),
  CHECK (discount_type <> 'FIXED' OR discount_value = TRUNC(discount_value)),
  CHECK (days_of_week <@ ARRAY[0,1,2,3,4,5,6]::SMALLINT[])
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_catalogue_promotion_code
  ON catalogue_promotions(organisation_id, UPPER(code));
CREATE INDEX IF NOT EXISTS idx_catalogue_promotions_schedule
  ON catalogue_promotions(organisation_id, status, starts_at, ends_at);
CREATE TABLE IF NOT EXISTS catalogue_promotion_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  promotion_id UUID NOT NULL REFERENCES catalogue_promotions(id) ON DELETE RESTRICT,
  event_type TEXT NOT NULL CHECK (event_type IN ('CREATED','ACTIVATED','PAUSED','ARCHIVED','UPDATED','PREVIEWED')),
  actor_user_id UUID REFERENCES users(id),
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_catalogue_promotion_events
  ON catalogue_promotion_events(organisation_id, promotion_id, created_at DESC);
