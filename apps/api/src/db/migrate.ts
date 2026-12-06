import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { pool } from './pool.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(here, '../..', 'src/db');
const LOCK_CLASS = 598;
const LOCK_OBJECT = 1;
let client: Awaited<ReturnType<typeof pool.connect>> | undefined;
let activeMigration = '<startup>';
let lockAcquired = false;

function describeDatabaseError(error: unknown): Record<string, unknown> {
  if (!(error instanceof Error)) return { message: String(error) };
  const candidate = error as Error & { code?: string; detail?: string; hint?: string; position?: string; constraint?: string; table?: string; column?: string };
  return {
    message: candidate.message,
    ...(candidate.code ? { code: candidate.code } : {}),
    ...(candidate.detail ? { detail: candidate.detail } : {}),
    ...(candidate.hint ? { hint: candidate.hint } : {}),
    ...(candidate.position ? { position: candidate.position } : {}),
    ...(candidate.constraint ? { constraint: candidate.constraint } : {}),
    ...(candidate.table ? { table: candidate.table } : {}),
    ...(candidate.column ? { column: candidate.column } : {})
  };
}

try {
  console.info(`[migrate] connecting to PostgreSQL; migration directory=${migrationsDir}`);
  client = await pool.connect();
  await client.query('SELECT pg_advisory_lock($1::integer, $2::integer)', [LOCK_CLASS, LOCK_OBJECT]);
  lockAcquired = true;
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await client.query(`CREATE TABLE IF NOT EXISTS schema_migration_checksums (filename TEXT PRIMARY KEY, sha256 CHAR(64) NOT NULL, verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
  const files = (await fs.readdir(migrationsDir))
    .filter((name) => /^\d+_.*\.sql$/.test(name))
    .sort();
  console.info(`[migrate] discovered ${files.length} SQL migrations`);
  if (files.length === 0) throw new Error(`No SQL migrations found in ${migrationsDir}`);

  for (const filename of files) {
    activeMigration = filename;
    const sql = await fs.readFile(path.join(migrationsDir, filename), 'utf8');
    if (!sql.trim()) throw new Error(`Migration ${filename} is empty`);
    const sha256 = createHash('sha256').update(sql).digest('hex');
    const exists = await client.query('SELECT 1 FROM schema_migrations WHERE filename = $1', [filename]);
    if (exists.rowCount) {
      const prior = await client.query('SELECT sha256 FROM schema_migration_checksums WHERE filename=$1', [filename]);
      if (prior.rowCount && prior.rows[0].sha256.trim() !== sha256) {
        throw new Error(`Migration checksum mismatch for ${filename}; do not edit an applied migration. Create a forward migration instead.`);
      }
      if (!prior.rowCount) await client.query('INSERT INTO schema_migration_checksums(filename,sha256) VALUES($1,$2) ON CONFLICT(filename) DO NOTHING', [filename, sha256]);
      console.info(`[migrate] SKIP ${filename}`);
      continue;
    }
    console.info(`[migrate] APPLY ${filename}`);
    await client.query('BEGIN');
    try {
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations(filename) VALUES ($1)', [filename]);
      await client.query('INSERT INTO schema_migration_checksums(filename,sha256) VALUES($1,$2)', [filename, sha256]);
      await client.query('COMMIT');
      console.info(`[migrate] APPLIED ${filename}`);
    } catch (error) {
      await client.query('ROLLBACK');
      console.error(`[migrate] FAILED ${filename}`, describeDatabaseError(error));
      throw error;
    }
  }
  console.info(`[migrate] SUCCESS: ${files.length} migrations checked`);
} catch (error) {
  console.error(`[migrate] ABORTED at ${activeMigration}`, describeDatabaseError(error));
  process.exitCode = 1;
} finally {
  if (client && lockAcquired) {
    try { await client.query('SELECT pg_advisory_unlock($1::integer, $2::integer)', [LOCK_CLASS, LOCK_OBJECT]); }
    catch (error) { console.error('[migrate] advisory unlock failed', describeDatabaseError(error)); process.exitCode = 1; }
  }
  client?.release();
  await pool.end();
}
