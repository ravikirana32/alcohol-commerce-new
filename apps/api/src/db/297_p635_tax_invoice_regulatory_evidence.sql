-- P635: immutable tax invoice evidence references the original tax calculation snapshots.
-- This stores evidence metadata; it does not certify statutory compliance or generate a legally approved invoice format.
CREATE TABLE IF NOT EXISTS tax_invoice_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE RESTRICT,
  outlet_id UUID NOT NULL REFERENCES outlets(id) ON DELETE RESTRICT,
  source_type TEXT NOT NULL CHECK (source_type IN ('RETAIL_SALE','BAR_TICKET')),
  source_id UUID NOT NULL,
  invoice_number TEXT NOT NULL,
  issued_at TIMESTAMPTZ NOT NULL,
  seller_name TEXT NOT NULL CHECK (length(trim(seller_name)) BETWEEN 1 AND 200),
  seller_address TEXT NOT NULL CHECK (length(trim(seller_address)) BETWEEN 1 AND 1000),
  seller_gstin TEXT,
  buyer_name TEXT,
  buyer_address TEXT,
  buyer_gstin TEXT,
  place_of_supply TEXT NOT NULL CHECK (place_of_supply ~ '^[A-Z]{2}(-[A-Z0-9]{1,3})?$'),
  tax_snapshot_ids UUID[] NOT NULL CHECK (cardinality(tax_snapshot_ids) > 0),
  evidence JSONB NOT NULL,
  evidence_hash CHAR(64) NOT NULL CHECK (evidence_hash ~ '^[a-f0-9]{64}$'),
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organisation_id, invoice_number),
  UNIQUE (organisation_id, source_type, source_id)
);
CREATE INDEX IF NOT EXISTS idx_tax_invoice_evidence_outlet_issued ON tax_invoice_evidence(organisation_id,outlet_id,issued_at DESC);
CREATE TABLE IF NOT EXISTS tax_invoice_evidence_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_evidence_id UUID NOT NULL REFERENCES tax_invoice_evidence(id) ON DELETE RESTRICT,
  tax_snapshot_id UUID NOT NULL REFERENCES tax_calculation_snapshots(id) ON DELETE RESTRICT,
  snapshot_hash CHAR(64) NOT NULL CHECK (snapshot_hash ~ '^[a-f0-9]{64}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(invoice_evidence_id,tax_snapshot_id)
);
CREATE INDEX IF NOT EXISTS idx_tax_invoice_evidence_snapshots_tax ON tax_invoice_evidence_snapshots(tax_snapshot_id);
CREATE OR REPLACE FUNCTION p635_reject_tax_invoice_snapshot_link_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'P635 invoice tax snapshot links are append-only'; END $$;
DROP TRIGGER IF EXISTS tax_invoice_evidence_snapshots_immutable ON tax_invoice_evidence_snapshots;
CREATE TRIGGER tax_invoice_evidence_snapshots_immutable BEFORE UPDATE OR DELETE ON tax_invoice_evidence_snapshots FOR EACH ROW EXECUTE FUNCTION p635_reject_tax_invoice_snapshot_link_mutation();
CREATE OR REPLACE FUNCTION p635_reject_tax_invoice_evidence_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'P635 tax invoice evidence is append-only'; END $$;
DROP TRIGGER IF EXISTS tax_invoice_evidence_immutable ON tax_invoice_evidence;
CREATE TRIGGER tax_invoice_evidence_immutable BEFORE UPDATE OR DELETE ON tax_invoice_evidence FOR EACH ROW EXECUTE FUNCTION p635_reject_tax_invoice_evidence_mutation();

CREATE TABLE IF NOT EXISTS regulatory_export_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE RESTRICT,
  outlet_id UUID REFERENCES outlets(id) ON DELETE RESTRICT,
  jurisdiction_code CHAR(2) NOT NULL,
  report_code TEXT NOT NULL CHECK (report_code ~ '^[A-Z0-9_-]{3,80}$'),
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'PREPARED' CHECK (status IN ('PREPARED','REVIEWED','REJECTED','EXPORTED')),
  source_counts JSONB NOT NULL DEFAULT '{}'::jsonb,
  totals JSONB NOT NULL DEFAULT '{}'::jsonb,
  content_hash CHAR(64) NOT NULL CHECK (content_hash ~ '^[a-f0-9]{64}$'),
  prepared_by UUID NOT NULL REFERENCES users(id),
  reviewed_by UUID REFERENCES users(id),
  reviewed_at TIMESTAMPTZ,
  exported_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (period_end >= period_start),
  CHECK (reviewed_by IS NULL OR reviewed_by <> prepared_by)
);
CREATE INDEX IF NOT EXISTS idx_regulatory_export_runs_period ON regulatory_export_runs(organisation_id,jurisdiction_code,period_start,period_end);
INSERT INTO role_permissions(role_code,permission_code) VALUES
 ('PLATFORM_ADMIN','tax:invoice-evidence:read'),('RETAIL_OWNER','tax:invoice-evidence:read'),('BAR_OWNER','tax:invoice-evidence:read'),
 ('RETAIL_MANAGER','tax:invoice-evidence:read'),('BAR_MANAGER','tax:invoice-evidence:read'),
 ('PLATFORM_ADMIN','tax:invoice-evidence:create'),('RETAIL_OWNER','tax:invoice-evidence:create'),('BAR_OWNER','tax:invoice-evidence:create'),
 ('RETAIL_MANAGER','tax:invoice-evidence:create'),('BAR_MANAGER','tax:invoice-evidence:create')
ON CONFLICT DO NOTHING;
COMMENT ON TABLE tax_invoice_evidence IS 'P635 immutable invoice evidence metadata linked to immutable P534 tax snapshots; not a legal compliance certification.';
COMMENT ON TABLE regulatory_export_runs IS 'P635 versioned regulatory export evidence metadata; exported data requires external statutory review.';
