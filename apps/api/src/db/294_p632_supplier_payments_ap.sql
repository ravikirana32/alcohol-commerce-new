-- P632: supplier payment approvals, invoice allocations and AP ageing evidence.
-- Posting updates the supplier subledger only; it does not dispatch bank/payment providers
-- and does not create GL journals. Finance posting remains a separately approved workflow.
CREATE UNIQUE INDEX IF NOT EXISTS uq_p632_suppliers_id_org ON suppliers(id,organisation_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_p632_outlets_id_org ON outlets(id,organisation_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_p632_supplier_invoices_scope ON supplier_invoices(id,organisation_id,supplier_id);

CREATE TABLE IF NOT EXISTS supplier_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL,
  outlet_id UUID,
  payment_number TEXT NOT NULL,
  payment_date DATE NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('CASH','BANK_TRANSFER','CHEQUE','UPI','OTHER')),
  reference TEXT,
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','APPROVED','REJECTED','POSTED','VOID')),
  idempotency_key TEXT,
  request_fingerprint CHAR(64),
  created_by UUID NOT NULL REFERENCES users(id),
  reviewed_by UUID REFERENCES users(id),
  reviewed_at TIMESTAMPTZ,
  review_reason TEXT,
  posted_by UUID REFERENCES users(id),
  posted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organisation_id,payment_number),
  UNIQUE (organisation_id,idempotency_key),
  UNIQUE (id,organisation_id),
  UNIQUE (id,organisation_id,supplier_id),
  FOREIGN KEY (supplier_id,organisation_id) REFERENCES suppliers(id,organisation_id) ON DELETE RESTRICT,
  FOREIGN KEY (outlet_id,organisation_id) REFERENCES outlets(id,organisation_id) ON DELETE RESTRICT,
  CHECK (reviewed_by IS NULL OR reviewed_by <> created_by),
  CHECK (posted_at IS NULL OR status='POSTED')
);
CREATE TABLE IF NOT EXISTS supplier_payment_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  payment_id UUID NOT NULL,
  supplier_invoice_id UUID NOT NULL,
  supplier_id UUID NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (payment_id,supplier_invoice_id),
  FOREIGN KEY (payment_id,organisation_id,supplier_id) REFERENCES supplier_payments(id,organisation_id,supplier_id) ON DELETE RESTRICT,
  FOREIGN KEY (supplier_invoice_id,organisation_id,supplier_id) REFERENCES supplier_invoices(id,organisation_id,supplier_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_supplier_payments_ap_supplier
  ON supplier_payments(organisation_id,supplier_id,payment_date DESC,status);
CREATE INDEX IF NOT EXISTS idx_supplier_payment_alloc_invoice
  ON supplier_payment_allocations(organisation_id,supplier_invoice_id,payment_id);
CREATE INDEX IF NOT EXISTS idx_supplier_invoices_ap_due
  ON supplier_invoices(organisation_id,supplier_id,due_date,invoice_date)
  WHERE status IN ('OPEN','PART_PAID','DISPUTED');
CREATE TABLE IF NOT EXISTS supplier_payment_audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  payment_id UUID NOT NULL,
  actor_user_id UUID REFERENCES users(id),
  event_type TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (payment_id,organisation_id) REFERENCES supplier_payments(id,organisation_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_supplier_payment_audit
  ON supplier_payment_audit_events(organisation_id,payment_id,created_at DESC);
INSERT INTO role_permissions(role_code,permission_code) VALUES
 ('RETAIL_OWNER','procurement:approve'),('BAR_OWNER','procurement:approve')
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION p632_prevent_posted_supplier_payment_mutation() RETURNS trigger AS $$
BEGIN
  IF OLD.status='POSTED' THEN
    RAISE EXCEPTION 'P632 posted supplier payment is immutable';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_p632_supplier_payment_immutable ON supplier_payments;
CREATE TRIGGER trg_p632_supplier_payment_immutable BEFORE UPDATE OR DELETE ON supplier_payments
  FOR EACH ROW EXECUTE FUNCTION p632_prevent_posted_supplier_payment_mutation();

CREATE OR REPLACE FUNCTION p632_prevent_supplier_payment_evidence_mutation() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'P632 supplier payment evidence is append-only'; END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_p632_payment_allocation_immutable ON supplier_payment_allocations;
CREATE TRIGGER trg_p632_payment_allocation_immutable BEFORE UPDATE OR DELETE ON supplier_payment_allocations
  FOR EACH ROW EXECUTE FUNCTION p632_prevent_supplier_payment_evidence_mutation();
DROP TRIGGER IF EXISTS trg_p632_payment_audit_immutable ON supplier_payment_audit_events;
CREATE TRIGGER trg_p632_payment_audit_immutable BEFORE UPDATE OR DELETE ON supplier_payment_audit_events
  FOR EACH ROW EXECUTE FUNCTION p632_prevent_supplier_payment_evidence_mutation();
