import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('../src/db/pool.js', () => ({ pool: { query } }));
vi.mock('../src/middleware/authenticate.js', () => ({
  authenticate: (req: any, _res: any, next: any) => {
    const permissions = (req.header('x-test-permissions') ?? '').split(',').filter(Boolean);
    req.auth = { userId: 'user-test', organisationId: req.header('x-test-org') ?? 'org-a', isPlatformAdmin: false, permissions };
    next();
  }
}));

import { financeAutomationRouter } from '../src/routes/financeAutomation.js';

function buildApp() {
  const app = express();
  app.use('/api/v1', financeAutomationRouter);
  return app;
}
const endpoint = '/api/v1/finance/reconciliation/exceptions/comparison-evidence';

describe('P622 comparison evidence pagination route', () => {
  beforeEach(() => query.mockReset());

  it('requires finance:view before executing either query', async () => {
    const response = await request(buildApp()).get(endpoint);
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('PERMISSION_DENIED');
    expect(query).not.toHaveBeenCalled();
  });

  it('uses default page size and returns page metadata', async () => {
    query.mockImplementation(async (sql: string) => sql.includes('COUNT(*)')
      ? { rowCount: 1, rows: [{ total: 31 }] }
      : { rowCount: 25, rows: Array.from({ length: 25 }, (_, i) => ({ id: `e-${i}` })) });
    const response = await request(buildApp()).get(endpoint).set('x-test-permissions', 'finance:view');
    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(25);
    expect(response.body.meta).toEqual({ limit: 25, offset: 0, total: 31, hasMore: true });
    expect(query).toHaveBeenCalledTimes(2);
    for (const [sql, params] of query.mock.calls) {
      expect(sql).toContain('organisation_id=$1');
      expect(params[0]).toBe('org-a');
    }
  });

  it('accepts the maximum limit and maximum offset boundary', async () => {
    query.mockResolvedValue({ rowCount: 0, rows: [{ total: 0 }] });
    const response = await request(buildApp()).get(`${endpoint}?limit=100&offset=1000000`)
      .set('x-test-permissions', 'finance:view').set('x-test-org', 'org-b');
    expect(response.status).toBe(200);
    expect(response.body.meta).toEqual({ limit: 100, offset: 1000000, total: 0, hasMore: false });
    expect(query).toHaveBeenCalledTimes(2);
    for (const [sql, params] of query.mock.calls) {
      expect(sql).toContain('organisation_id=$1');
      expect(params[0]).toBe('org-b');
    }
  });

  it.each([
    ['limit=0', '?limit=0'], ['limit=101', '?limit=101'], ['limit=1.5', '?limit=1.5'],
    ['offset=-1', '?offset=-1'], ['offset=1000001', '?offset=1000001'], ['offset=2.2', '?offset=2.2']
  ])('rejects invalid pagination query %s without querying storage', async (_label, queryString) => {
    const response = await request(buildApp()).get(`${endpoint}${queryString}`).set('x-test-permissions', 'finance:view');
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_PAGINATION');
    expect(query).not.toHaveBeenCalled();
  });

  it('does not expose rows from another organisation when the count is zero', async () => {
    query.mockImplementation(async (sql: string) => sql.includes('COUNT(*)')
      ? { rowCount: 1, rows: [{ total: 0 }] }
      : { rowCount: 0, rows: [] });
    const response = await request(buildApp()).get(endpoint).set('x-test-permissions', 'finance:view').set('x-test-org', 'org-c');
    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
    expect(response.body.meta.total).toBe(0);
    expect(query.mock.calls.every(([, params]) => params[0] === 'org-c')).toBe(true);
  });

  it('uses deterministic ordering and parameterized limit/offset', async () => {
    query.mockResolvedValue({ rowCount: 0, rows: [{ total: 0 }] });
    await request(buildApp()).get(`${endpoint}?limit=7&offset=14`).set('x-test-permissions', 'finance:view');
    const listCall = query.mock.calls.find(([sql]) => String(sql).includes('ORDER BY compared_at'));
    expect(listCall).toBeTruthy();
    expect(listCall?.[0]).toContain('ORDER BY compared_at DESC,id DESC LIMIT $2 OFFSET $3');
    expect(listCall?.[1]).toEqual(['org-a', 7, 14]);
  });
});
