import { describe, expect, it } from 'vitest';
import { validateEnvironmentConfig } from '../src/services/environmentConfig.js';

const base = { JWT_SECRET: 'x'.repeat(48), WEB_ORIGIN: 'http://localhost:5174' };

describe('P598 database environment validation', () => {
  it('accepts a DATABASE_URL connection string', () => {
    expect(validateEnvironmentConfig({ ...base, DATABASE_URL: 'postgresql://acp:secret@postgres:5432/acp' }).ready).toBe(true);
  });

  it('accepts discrete PG variables for Docker service networking', () => {
    expect(validateEnvironmentConfig({ ...base, PGHOST: 'postgres', PGPORT: '5432', PGDATABASE: 'acp', PGUSER: 'acp', PGPASSWORD: 'p@ss:/#%' }).ready).toBe(true);
  });

  it('rejects incomplete discrete PG configuration', () => {
    const result = validateEnvironmentConfig({ ...base, PGHOST: 'postgres', PGDATABASE: 'acp', PGUSER: 'acp' });
    expect(result.ready).toBe(false);
    expect(result.missing).toContain('DATABASE_URL or PGHOST/PGDATABASE/PGUSER/PGPASSWORD');
  });

  it('rejects missing or weak JWT secrets', () => {
    expect(validateEnvironmentConfig({ DATABASE_URL: 'postgresql://localhost/acp', WEB_ORIGIN: base.WEB_ORIGIN }).ready).toBe(false);
    expect(validateEnvironmentConfig({ DATABASE_URL: 'postgresql://localhost/acp', WEB_ORIGIN: base.WEB_ORIGIN, JWT_SECRET: 'short' }).weakSecret).toBe(true);
  });
});
