import pg from 'pg';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const databaseUrl = process.env.P623_COMPARISON_EVIDENCE_TEST_DATABASE_URL;
const parsed = databaseUrl ? new URL(databaseUrl) : null;
const databaseName = parsed?.pathname.replace(/^\/+/, '').toLowerCase() ?? '';
if (databaseUrl && (
  !['postgres:', 'postgresql:'].includes(parsed?.protocol ?? '')
  || !['localhost', '127.0.0.1', '::1'].includes(parsed?.hostname ?? '')
  || !/(^|_)test($|_)/.test(databaseName)
)) {
  throw new Error('P623_COMPARISON_EVIDENCE_TEST_DATABASE_URL must target a loopback PostgreSQL database with a test database name');
}

let pool: pg.Pool;
let organisationIds: string[] = [];
const fingerprint = () => randomUUID().replaceAll('-', '').padEnd(64, '0').slice(0, 64);

describe.skipIf(!databaseUrl)('P623 PostgreSQL comparison evidence controls', () => {
  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: databaseUrl, max: 2 });
    await pool.query('SELECT 1 FROM p614_reconciliation_comparison_evidence LIMIT 0');
    const orgs = await pool.query('SELECT id FROM organisations ORDER BY id LIMIT 2');
    organisationIds = orgs.rows.map((row: { id: string }) => row.id);
    if (organisationIds.length < 2) {
      throw new Error('P623 database acceptance requires at least two existing organisations in the disposable test database');
    }
  });

  afterAll(async () => {
    await pool?.end();
  });

  it('has the P621 pagination columns and supporting tenant/order indexes', async () => {
    const columns = await pool.query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema=current_schema() AND table_name='p614_reconciliation_comparison_evidence'`
    );
    const names = new Set(columns.rows.map((row: { column_name: string }) => row.column_name));
    for (const name of ['organisation_id', 'compared_at', 'id', 'comparison_fingerprint', 'policy_version', 'fingerprint_algorithm']) {
      expect(names.has(name)).toBe(true);
    }
    const indexes = await pool.query(
      `SELECT indexname, indexdef FROM pg_indexes
       WHERE schemaname=current_schema() AND tablename='p614_reconciliation_comparison_evidence'`
    );
    expect(indexes.rows.some((row: { indexdef: string }) => /organisation_id.*compared_at DESC/.test(row.indexdef))).toBe(true);
    expect(indexes.rows.some((row: { indexdef: string }) => /UNIQUE INDEX.*organisation_id.*comparison_fingerprint/.test(row.indexdef))).toBe(true);
  });

  it('isolates list and count results by organisation and applies stable pagination', async () => {
    const [orgA, orgB] = organisationIds;
    const client = await pool.connect();
    const rows = [
      { id: randomUUID(), org: orgA, source: randomUUID(), recheck: randomUUID(), fp: fingerprint(), at: '2026-01-01T00:00:00Z' },
      { id: randomUUID(), org: orgA, source: randomUUID(), recheck: randomUUID(), fp: fingerprint(), at: '2026-01-01T00:00:00Z' },
      { id: randomUUID(), org: orgA, source: randomUUID(), recheck: randomUUID(), fp: fingerprint(), at: '2025-12-31T00:00:00Z' },
      { id: randomUUID(), org: orgB, source: randomUUID(), recheck: randomUUID(), fp: fingerprint(), at: '2026-01-02T00:00:00Z' }
    ];
    try {
      await client.query('BEGIN');
      for (const row of rows) {
        await client.query(
          `INSERT INTO p614_reconciliation_comparison_evidence
           (id,organisation_id,phase_code,source_run_id,recheck_run_id,source_fingerprint,recheck_fingerprint,comparison_payload,comparison_fingerprint,compared_at)
           VALUES($1,$2,'P603',$3,$4,$5,$6,'{}'::jsonb,$7,$8)`,
          [row.id, row.org, row.source, row.recheck, fingerprint(), fingerprint(), row.fp, row.at]
        );
      }
      const page = await client.query(
        `SELECT id FROM p614_reconciliation_comparison_evidence WHERE organisation_id=$1
         ORDER BY compared_at DESC,id DESC LIMIT $2 OFFSET $3`, [orgA, 2, 0]
      );
      const count = await client.query(
        'SELECT COUNT(*)::int AS total FROM p614_reconciliation_comparison_evidence WHERE organisation_id=$1', [orgA]
      );
      const otherTenant = await client.query(
        'SELECT COUNT(*)::int AS total FROM p614_reconciliation_comparison_evidence WHERE organisation_id=$1', [orgB]
      );
      expect(count.rows[0].total).toBe(3);
      expect(otherTenant.rows[0].total).toBe(1);
      expect(page.rows).toHaveLength(2);
      expect(page.rows.map((row: { id: string }) => row.id)).toEqual(
        rows.filter(row => row.org === orgA).sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id)).slice(0, 2).map(row => row.id)
      );
      await client.query('ROLLBACK');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  });

  it('enforces append-only evidence and organisation-scoped fingerprint uniqueness', async () => {
    const [orgA, orgB] = organisationIds;
    const client = await pool.connect();
    const fp = fingerprint();
    const makeInsert = (org: string) => client.query(
      `INSERT INTO p614_reconciliation_comparison_evidence
       (organisation_id,phase_code,source_run_id,recheck_run_id,source_fingerprint,recheck_fingerprint,comparison_payload,comparison_fingerprint,policy_version,fingerprint_algorithm)
       VALUES($1,'P603',$2,$3,$4,$5,'{}'::jsonb,$6,'P619','P619_CANONICAL_JSON_V1')`,
      [org, randomUUID(), randomUUID(), fingerprint(), fingerprint(), fp]
    );
    try {
      await client.query('BEGIN');
      await makeInsert(orgA);
      await client.query('SAVEPOINT duplicate_fingerprint');
      await expect(makeInsert(orgA)).rejects.toMatchObject({ code: '23505' });
      await client.query('ROLLBACK TO SAVEPOINT duplicate_fingerprint');
      await makeInsert(orgB);
      const row = await client.query('SELECT id FROM p614_reconciliation_comparison_evidence WHERE organisation_id=$1 AND comparison_fingerprint=$2', [orgA, fp]);
      await client.query('SAVEPOINT immutable_update');
      await expect(client.query('UPDATE p614_reconciliation_comparison_evidence SET comparison_payload=$1 WHERE id=$2', ['{}', row.rows[0].id]))
        .rejects.toThrow(/append-only/i);
      await client.query('ROLLBACK TO SAVEPOINT immutable_update');
      await client.query('SAVEPOINT immutable_delete');
      await expect(client.query('DELETE FROM p614_reconciliation_comparison_evidence WHERE id=$1', [row.rows[0].id]))
        .rejects.toThrow(/append-only/i);
      await client.query('ROLLBACK TO SAVEPOINT immutable_delete');
      await client.query('ROLLBACK');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  });
});
