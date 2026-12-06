import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const databaseUrl = process.env.P600_RECONCILIATION_TEST_DATABASE_URL;
const parsed = databaseUrl ? new URL(databaseUrl) : null;
const databaseName = parsed?.pathname.replace(/^\/+/, '').toLowerCase() ?? '';
if (databaseUrl && (
  !['postgres:', 'postgresql:'].includes(parsed?.protocol ?? '')
  || !['localhost', '127.0.0.1', '::1'].includes(parsed?.hostname ?? '')
  || !/(^|_)test($|_)/.test(databaseName)
)) {
  throw new Error('P600_RECONCILIATION_TEST_DATABASE_URL must target a loopback PostgreSQL database with a test database name');
}

let pool: pg.Pool;

describe.skipIf(!databaseUrl)('P600 reconciliation database controls', () => {
  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: databaseUrl });
    await pool.query('SELECT 1 FROM p600_bank_reconciliation_attempts LIMIT 0');
    await pool.query('SELECT 1 FROM p600_chargeback_events LIMIT 0');
  });

  afterAll(async () => {
    await pool?.end();
  });

  it('keeps bank reconciliation attempts append-only', async () => {
    const result = await pool.query(
      `SELECT tgname FROM pg_trigger
        WHERE tgrelid='p600_bank_reconciliation_attempts'::regclass
          AND tgname='trg_p600_bank_attempts_immutable' AND NOT tgisinternal`
    );
    expect(result.rowCount).toBe(1);
  });

  it('keeps chargeback event history append-only', async () => {
    const result = await pool.query(
      `SELECT tgname FROM pg_trigger
        WHERE tgrelid='p600_chargeback_events'::regclass
          AND tgname='trg_p600_chargeback_events_immutable' AND NOT tgisinternal`
    );
    expect(result.rowCount).toBe(1);
  });

  it('stores bank matching variance and currency evidence', async () => {
    const columns = await pool.query(
      `SELECT column_name FROM information_schema.columns
        WHERE table_schema=current_schema() AND table_name='p600_bank_reconciliation_attempts'`
    );
    const names = new Set(columns.rows.map((row: { column_name: string }) => row.column_name));
    for (const name of ['bank_amount','settlement_net_amount','bank_currency','settlement_currency','variance_amount','result']) {
      expect(names.has(name)).toBe(true);
    }
  });
});
