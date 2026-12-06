-- P641: device fleet binding, remote operational command queue and append-only evidence.
ALTER TABLE pos_devices ADD COLUMN IF NOT EXISTS assigned_outlet_id UUID REFERENCES outlets(id) ON DELETE RESTRICT;
ALTER TABLE pos_devices ADD COLUMN IF NOT EXISTS last_command_at TIMESTAMPTZ;
ALTER TABLE pos_devices ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_p641_devices_org_outlet_status ON pos_devices(organisation_id,assigned_outlet_id,status);

-- Composite uniqueness allows database-enforced tenant consistency for device/outlet references.
CREATE UNIQUE INDEX IF NOT EXISTS uq_p641_outlets_id_org ON outlets(id,organisation_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_p641_devices_id_org ON pos_devices(id,organisation_id);
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='fk_p641_device_assigned_outlet_org') THEN
  ALTER TABLE pos_devices ADD CONSTRAINT fk_p641_device_assigned_outlet_org
   FOREIGN KEY(assigned_outlet_id,organisation_id) REFERENCES outlets(id,organisation_id) ON DELETE RESTRICT;
 END IF;
END $$;

CREATE TABLE IF NOT EXISTS p641_device_outlet_bindings (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE RESTRICT,
 device_id UUID NOT NULL REFERENCES pos_devices(id) ON DELETE RESTRICT, outlet_id UUID NOT NULL REFERENCES outlets(id) ON DELETE RESTRICT,
 binding_status TEXT NOT NULL CHECK(binding_status IN ('ACTIVE','RELEASED')),
 bound_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT, bound_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 released_by UUID REFERENCES users(id) ON DELETE RESTRICT, released_at TIMESTAMPTZ,
 CHECK((binding_status='ACTIVE' AND released_at IS NULL) OR (binding_status='RELEASED' AND released_at IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_p641_active_device_binding ON p641_device_outlet_bindings(device_id) WHERE binding_status='ACTIVE';
CREATE INDEX IF NOT EXISTS idx_p641_bindings_org_outlet ON p641_device_outlet_bindings(organisation_id,outlet_id,binding_status);

ALTER TABLE p641_device_outlet_bindings DROP CONSTRAINT IF EXISTS fk_p641_binding_device_org;
ALTER TABLE p641_device_outlet_bindings ADD CONSTRAINT fk_p641_binding_device_org
 FOREIGN KEY(device_id,organisation_id) REFERENCES pos_devices(id,organisation_id) ON DELETE RESTRICT;
ALTER TABLE p641_device_outlet_bindings DROP CONSTRAINT IF EXISTS fk_p641_binding_outlet_org;
ALTER TABLE p641_device_outlet_bindings ADD CONSTRAINT fk_p641_binding_outlet_org
 FOREIGN KEY(outlet_id,organisation_id) REFERENCES outlets(id,organisation_id) ON DELETE RESTRICT;

CREATE TABLE IF NOT EXISTS p641_device_commands (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE RESTRICT,
 device_id UUID NOT NULL REFERENCES pos_devices(id) ON DELETE RESTRICT,
 command_type TEXT NOT NULL CHECK(command_type IN ('FORCE_SYNC','CONFIG_REFRESH','LOCK_SESSION')),
 command_payload JSONB NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(command_payload)='object'),
 reason TEXT NOT NULL CHECK(length(reason) BETWEEN 8 AND 500),
 status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','ACKNOWLEDGED','FAILED','EXPIRED','CANCELLED')),
 created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 expires_at TIMESTAMPTZ NOT NULL, acknowledged_at TIMESTAMPTZ, acknowledged_by UUID REFERENCES users(id) ON DELETE RESTRICT,
 result_code TEXT, result_detail TEXT,
 CHECK(expires_at>created_at), CHECK(result_detail IS NULL OR length(result_detail)<=1000)
);
CREATE INDEX IF NOT EXISTS idx_p641_commands_device_pending ON p641_device_commands(organisation_id,device_id,status,created_at DESC);

CREATE TABLE IF NOT EXISTS p641_device_audit_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE RESTRICT,
 device_id UUID NOT NULL REFERENCES pos_devices(id) ON DELETE RESTRICT, event_type TEXT NOT NULL,
 actor_user_id UUID REFERENCES users(id) ON DELETE RESTRICT, event_data JSONB NOT NULL DEFAULT '{}'::jsonb,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_p641_device_audit_recent ON p641_device_audit_events(organisation_id,device_id,created_at DESC);
CREATE OR REPLACE FUNCTION p641_reject_device_audit_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'P641 device audit evidence is append-only'; END; $$;
DROP TRIGGER IF EXISTS trg_p641_device_audit_immutable ON p641_device_audit_events;
CREATE TRIGGER trg_p641_device_audit_immutable BEFORE UPDATE OR DELETE ON p641_device_audit_events FOR EACH ROW EXECUTE FUNCTION p641_reject_device_audit_mutation();

INSERT INTO role_permissions(role_code,permission_code) VALUES
 ('PLATFORM_ADMIN','device:fleet:read'),('PLATFORM_ADMIN','device:fleet:manage'),
 ('RETAIL_OWNER','device:fleet:read'),('RETAIL_OWNER','device:fleet:manage'),
 ('BAR_OWNER','device:fleet:read'),('BAR_OWNER','device:fleet:manage'),
 ('RETAIL_MANAGER','device:fleet:read'),('BAR_MANAGER','device:fleet:read'),('OUTLET_MANAGER','device:fleet:read')
ON CONFLICT DO NOTHING;
