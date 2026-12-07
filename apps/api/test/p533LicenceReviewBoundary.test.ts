import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('../src/db/pool.js', () => ({ pool: { query } }));
vi.mock('../src/middleware/authenticate.js', () => ({
  authenticate: (req: any, _res: any, next: any) => {
    req.auth = {
      userId: 'platform-reviewer',
      organisationId: null,
      isPlatformAdmin: true,
      permissions: (req.header('x-test-permissions') ?? '').split(',').filter(Boolean)
    };
    next();
  }
}));

import { operationsRouter } from '../src/routes/operations.js';

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/v1', operationsRouter);
  return app;
}

const licenceId = '00000000-0000-4000-8000-000000000101';
const review = () => request(buildApp()).post(`/api/v1/licences/${licenceId}/review`)
  .set('x-test-permissions', 'licence:review');

describe('P533 outlet licence review boundary', () => {
  beforeEach(() => query.mockReset());

  it('requires explicit evidence-backed reviewer notes', async () => {
    const response = await review().send({ decision: 'VERIFIED', notes: '   ' });
    expect(response.status).toBe(400);
    expect(query).not.toHaveBeenCalled();
  });

  it('only reviews submitted or under-review licences', async () => {
    query.mockResolvedValueOnce({ rowCount: 0, rows: [] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: licenceId }] });
    const response = await review().send({ decision: 'VERIFIED', notes: 'Official licence document checked' });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('LICENCE_NOT_REVIEWABLE');
    expect(query.mock.calls[0][0]).toContain("status IN ('SUBMITTED','UNDER_REVIEW')");
    expect(query).toHaveBeenCalledTimes(2);
  });
});
