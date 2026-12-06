-- P599: durable payment-provider webhook inbox.
-- Webhook intake records verified provider events only. It does not post financial
-- transactions; the existing server-side payment verification remains authoritative.
CREATE TABLE IF NOT EXISTS p599_payment_webhook_inbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL CHECK (provider IN ('razorpay')),
  provider_event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL,
  payload_sha256 CHAR(64) NOT NULL,
  signature_verified BOOLEAN NOT NULL DEFAULT TRUE CHECK (signature_verified = TRUE),
  processing_status TEXT NOT NULL DEFAULT 'RECEIVED'
    CHECK (processing_status IN ('RECEIVED','PROCESSING','PROCESSED','RETRY','REVIEW_REQUIRED','FAILED')),
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_attempt_at TIMESTAMPTZ,
  processed_at TIMESTAMPTZ,
  last_error_code TEXT,
  UNIQUE (provider, provider_event_id)
);

CREATE INDEX IF NOT EXISTS idx_p599_webhook_inbox_pending
  ON p599_payment_webhook_inbox (received_at, id)
  WHERE processing_status IN ('RECEIVED','RETRY');

CREATE INDEX IF NOT EXISTS idx_p599_webhook_inbox_event
  ON p599_payment_webhook_inbox (provider, event_type, received_at DESC);

COMMENT ON TABLE p599_payment_webhook_inbox IS
  'P599 verified provider event inbox; financial posting is intentionally performed by separately accepted reconciliation workflows.';
