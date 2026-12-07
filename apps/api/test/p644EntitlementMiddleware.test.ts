import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/db/pool.js', () => ({
  pool: { query: vi.fn() }
}));

import { pool } from '../src/db/pool.js';
import { requireEntitlement } from '../src/middleware/requireEntitlement.js';

function createApp(isPlatformAdmin = false) {
  const app = express();
  app.get('/feature', (req, _res, next) => {
    req.auth = {
      userId: '00000000-0000-4000-8000-000000000001',
      email: 'admin@example.test',
      displayName: 'Test Admin',
      isPlatformAdmin,
      organisationId: isPlatformAdmin ? null : '00000000-0000-4000-8000-000000000002',
      roleCode: isPlatformAdmin ? null : 'BRAND_ADMIN',
      sessionId: '00000000-0000-4000-8000-000000000003',
      permissions: []
    };
    next();
  }, requireEntitlement('brand_portal'), (_req, res) => res.status(204).end());
  return app;
}

describe('subscription entitlement middleware', () => {
  beforeEach(() => vi.mocked(pool.query).mockReset());

  it('blocks tenant API access when the subscription explicitly disables the feature', async () => {
    vi.mocked(pool.query).mockResolvedValue({ rows: [{ entitlement: false }] } as never);
    const response = await request(createApp()).get('/feature');
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('SUBSCRIPTION_ENTITLEMENT_REQUIRED');
  });

  it('preserves access when the plan has no value for the feature key', async () => {
    vi.mocked(pool.query).mockResolvedValue({ rows: [{ entitlement: null }] } as never);
    const response = await request(createApp()).get('/feature');
    expect(response.status).toBe(204);
  });

  it('does not apply tenant entitlements to platform administrators', async () => {
    const response = await request(createApp(true)).get('/feature');
    expect(response.status).toBe(204);
    expect(pool.query).not.toHaveBeenCalled();
  });
});
