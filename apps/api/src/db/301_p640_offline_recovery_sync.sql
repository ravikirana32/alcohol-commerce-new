-- P640: durable conflict evidence and explicit device sequence recovery metadata.
-- This migration records sync conflicts; it does not authorise financial or inventory posting.
CREATE TABLE IF NOT EXISTS p640_offline_sync_conflicts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  outlet_id UUID NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  device_id UUID NOT NULL,
  batch_id UUID NOT NULL REFERENCES offline_sync_batches(id) ON DELETE RESTRICT,
  incoming_event_id TEXT NOT NULL,
  incoming_sequence BIGINT NOT NULL CHECK (incoming_sequence > 0),
  incoming_payload_hash TEXT NOT NULL CHECK (incoming_payload_hash ~ '^[a-f0-9]{64}$'),
  existing_event_id TEXT,
  existing_sequence BIGINT,
  conflict_kind TEXT NOT NULL CHECK (conflict_kind IN ('EVENT_ID_REUSE','SEQUENCE_REUSE')),
  resolution_status TEXT NOT NULL DEFAULT 'OPEN' CHECK (resolution_status IN ('OPEN','INVESTIGATING','RESOLVED','REJECTED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  resolved_by UUID REFERENCES users(id),
  resolution_reason TEXT,
  FOREIGN KEY(device_id,organisation_id,outlet_id) REFERENCES offline_sync_devices(id,organisation_id,outlet_id),
  CHECK ((resolution_status IN ('OPEN','INVESTIGATING') AND resolved_at IS NULL) OR (resolution_status IN ('RESOLVED','REJECTED') AND resolved_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_p640_sync_conflicts_open ON p640_offline_sync_conflicts(organisation_id,device_id,created_at DESC) WHERE resolution_status IN ('OPEN','INVESTIGATING');
CREATE INDEX IF NOT EXISTS idx_p640_sync_conflicts_batch ON p640_offline_sync_conflicts(batch_id,created_at);

ALTER TABLE offline_sync_batches ADD COLUMN IF NOT EXISTS acknowledged_through_sequence BIGINT NOT NULL DEFAULT 0 CHECK (acknowledged_through_sequence >= 0);
ALTER TABLE offline_sync_batches ADD COLUMN IF NOT EXISTS gap_detected BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE offline_sync_batches ADD COLUMN IF NOT EXISTS client_schema_version INTEGER NOT NULL DEFAULT 1 CHECK (client_schema_version > 0);

CREATE TABLE IF NOT EXISTS p640_device_sync_cursors (
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  outlet_id UUID NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  device_id UUID NOT NULL,
  highest_contiguous_sequence BIGINT NOT NULL DEFAULT 0 CHECK (highest_contiguous_sequence >= 0),
  highest_observed_sequence BIGINT NOT NULL DEFAULT 0 CHECK (highest_observed_sequence >= highest_contiguous_sequence),
  last_batch_id UUID REFERENCES offline_sync_batches(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(organisation_id,device_id),
  FOREIGN KEY(device_id,organisation_id,outlet_id) REFERENCES offline_sync_devices(id,organisation_id,outlet_id)
);

INSERT INTO role_permissions(role_code,permission_code) VALUES
 ('PLATFORM_ADMIN','offline:conflict:read'),('RETAIL_OWNER','offline:conflict:read'),('RETAIL_MANAGER','offline:conflict:read'),
 ('BAR_OWNER','offline:conflict:read'),('BAR_MANAGER','offline:conflict:read')
ON CONFLICT DO NOTHING;
