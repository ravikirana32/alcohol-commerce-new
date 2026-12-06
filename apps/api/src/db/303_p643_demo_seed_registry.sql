-- P643: records created by the disposable local demo seeder, enabling scoped reset.
-- This registry is not used by application business workflows.
CREATE TABLE IF NOT EXISTS demo_seed_records (
  id BIGSERIAL PRIMARY KEY,
  table_name TEXT NOT NULL CHECK (table_name ~ '^[a-z_][a-z0-9_]*$'),
  primary_key JSONB NOT NULL CHECK (jsonb_typeof(primary_key) = 'object'),
  seed_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (table_name, primary_key)
);
CREATE INDEX IF NOT EXISTS idx_demo_seed_records_table ON demo_seed_records(table_name);
COMMENT ON TABLE demo_seed_records IS 'Local disposable demo fixture ownership registry. Never use for production customer data.';
