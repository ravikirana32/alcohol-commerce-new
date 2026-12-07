import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('../src/db/pool.js', () => ({ pool: { query, connect: vi.fn() } }));
vi.mock('../src/middleware/authenticate.js', () => ({
  authenticate: (req: any, _res: any, next: any) => {
    const isPlatformAdmin = req.header('x-test-platform') === 'true';
    req.auth = {
      userId: 'reviewer-test',
      organisationId: isPlatformAdmin ? null : (req.header('x-test-org') ?? 'tenant-a'),
      isPlatformAdmin,
      permissions: (req.header('x-test-permissions') ?? '').split(',').filter(Boolean)
    };
    next();
  }
}));

import { exciseComplianceRouter } from '../src/routes/exciseCompliance.js';

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/v1', exciseComplianceRouter);
  return app;
}

const platformRead = (path: string) => request(buildApp()).get(path)
  .set('x-test-platform', 'true')
  .set('x-test-permissions', 'excise:read');
const outletA = '00000000-0000-4000-8000-000000000101';
const outletB = '00000000-0000-4000-8000-000000000102';
const licenceA = '00000000-0000-4000-8000-000000000201';
const licenceB = '00000000-0000-4000-8000-000000000202';

describe('P533 excise compliance route boundary', () => {
  beforeEach(() => query.mockReset());

  it('only exposes platform-wide outlet records to platform administrators', async () => {
    query.mockResolvedValue({ rowCount: 1, rows: [{ id: 'outlet-a', organisation_name: 'Tenant A' }] });
    const response = await platformRead('/api/v1/excise/platform/outlets');
    expect(response.status).toBe(200);
    expect(response.body.data[0].organisation_name).toBe('Tenant A');
    expect(query.mock.calls[0][0]).toContain("org.organisation_type<>'PLATFORM'");

    query.mockClear();
    const tenantResponse = await request(buildApp()).get('/api/v1/excise/platform/outlets')
      .set('x-test-permissions', 'excise:read');
    expect(tenantResponse.status).toBe(403);
    expect(tenantResponse.body.error.code).toBe('PLATFORM_ADMIN_REQUIRED');
    expect(query).not.toHaveBeenCalled();
  });

  it('scopes platform licence and decision reads through explicit admin endpoints', async () => {
    query.mockResolvedValue({ rowCount: 0, rows: [] });
    expect((await platformRead('/api/v1/excise/platform/outlets/00000000-0000-4000-8000-000000000001/licences')).status).toBe(200);
    expect((await platformRead('/api/v1/excise/platform/decisions')).status).toBe(200);
    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[0][0]).toContain('WHERE l.outlet_id=$1');
    expect(query.mock.calls[1][0]).toContain('ORDER BY d.evaluated_at DESC LIMIT 250');
  });

  it('allows source-backed rule corrections on rejected packs before resubmission', async () => {
    query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 'pack-a' }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 'rule-a', rule_key: 'MINIMUM_CUSTOMER_AGE' }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [] });
    const response = await request(buildApp())
      .post('/api/v1/excise/rule-packs/00000000-0000-4000-8000-000000000301/rules')
      .set('x-test-platform', 'true')
      .set('x-test-permissions', 'excise:manage-rules')
      .send({
        ruleKey: 'MINIMUM_CUSTOMER_AGE',
        ruleValue: { years: 21 },
        sourceReference: 'Current official excise rules',
        sourceUri: 'https://example.test/official-rule'
      });
    expect(response.status).toBe(201);
    expect(query.mock.calls[0][0]).toContain("status IN ('DRAFT','REJECTED')");
    expect(query.mock.calls[1][0]).toContain('ON CONFLICT(rule_pack_id,rule_key) DO UPDATE');
  });

  it('requires explicit reviewer notes before starting rule-pack review', async () => {
    const response = await request(buildApp())
      .post('/api/v1/excise/rule-packs/00000000-0000-4000-8000-000000000301/review')
      .set('x-test-platform', 'true')
      .set('x-test-permissions', 'excise:review-rules')
      .send({ decision: 'APPROVE', notes: '   ' });
    expect(response.status).toBe(400);
    expect(query).not.toHaveBeenCalled();
  });

  it('keeps tenant condition reads organisation-scoped while allowing explicit platform outlet review', async () => {
    query.mockResolvedValue({ rowCount: 0, rows: [] });
    const tenantResponse = await request(buildApp()).get(`/api/v1/outlets/${outletA}/excise/conditions`)
      .set('x-test-permissions', 'excise:read').set('x-test-org', 'tenant-a');
    expect(tenantResponse.status).toBe(200);
    expect(query.mock.calls[0][0]).toContain('WHERE c.organisation_id=$1 AND c.outlet_id=$2');
    expect(query.mock.calls[0][1]).toEqual(['tenant-a', outletA]);

    query.mockClear();
    const platformResponse = await platformRead(`/api/v1/outlets/${outletB}/excise/conditions`);
    expect(platformResponse.status).toBe(200);
    expect(query.mock.calls[0][0]).toContain('WHERE c.outlet_id=$1');
    expect(query.mock.calls[0][0]).not.toContain('c.organisation_id=$');
  });

  it('derives the tenant organisation from the selected outlet when platform admin submits licence hours', async () => {
    query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 'outlet-a', organisation_id: 'tenant-a' }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 'licence-a', status: 'VERIFIED' }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 'condition-a' }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [] });
    const response = await request(buildApp())
      .post(`/api/v1/outlets/${outletA}/licences/${licenceA}/excise-conditions`)
      .set('x-test-platform', 'true')
      .set('x-test-permissions', 'excise:manage-conditions')
      .send({ weeklyHours: { mon: { open: '10:00', close: '20:00' } } });
    expect(response.status).toBe(201);
    expect(query.mock.calls[2][1]).toEqual(['tenant-a', outletA, licenceA, '{"mon":{"open":"10:00","close":"20:00"}}', 'reviewer-test']);
    expect(query.mock.calls[3][1][0]).toBe('tenant-a');
  });

  it('does not let a tenant submit hours against an outlet from another organisation', async () => {
    query.mockResolvedValueOnce({ rowCount: 0, rows: [] });
    const response = await request(buildApp())
      .post(`/api/v1/outlets/${outletB}/licences/${licenceB}/excise-conditions`)
      .set('x-test-org', 'tenant-a')
      .set('x-test-permissions', 'excise:manage-conditions')
      .send({ weeklyHours: { mon: { open: '10:00', close: '20:00' } } });
    expect(response.status).toBe(404);
    expect(query.mock.calls[0][0]).toContain('WHERE id=$1 AND organisation_id=$2');
    expect(query.mock.calls[0][1]).toEqual([outletB, 'tenant-a']);
    expect(query).toHaveBeenCalledTimes(1);
  });
});
