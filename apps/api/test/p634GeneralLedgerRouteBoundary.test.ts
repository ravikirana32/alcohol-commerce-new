import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';

describe('P634 general ledger and period-close API authentication boundary', () => {
  it('requires authentication for journal register and detail', async () => {
    const list = await request(app).get('/api/v1/finance/journals');
    expect(list.status).toBe(401); expect(list.body.error.code).toBe('AUTH_REQUIRED');
    const detail = await request(app).get('/api/v1/finance/journals/00000000-0000-4000-8000-000000000001');
    expect(detail.status).toBe(401); expect(detail.body.error.code).toBe('AUTH_REQUIRED');
  });
  it('requires authentication for account activity', async () => {
    const r = await request(app).get('/api/v1/finance/accounts/00000000-0000-4000-8000-000000000001/activity');
    expect(r.status).toBe(401); expect(r.body.error.code).toBe('AUTH_REQUIRED');
  });
  it('requires authentication before manual journal creation', async () => {
    const r = await request(app).post('/api/v1/finance/journals').send({ description: 'Unauthenticated journal', lines: [] });
    expect(r.status).toBe(401); expect(r.body.error.code).toBe('AUTH_REQUIRED');
  });
  it('requires authentication for period-close request listing and review', async () => {
    const list = await request(app).get('/api/v1/finance/period-close/requests');
    expect(list.status).toBe(401); expect(list.body.error.code).toBe('AUTH_REQUIRED');
    const review = await request(app).post('/api/v1/finance/period-close/requests/00000000-0000-4000-8000-000000000001/review').send({ decision: 'APPROVE', reason: 'Independent reviewer checked evidence.' });
    expect(review.status).toBe(401); expect(review.body.error.code).toBe('AUTH_REQUIRED');
  });
  it('requires authentication before period-close checks create a request', async () => {
    const r = await request(app).post('/api/v1/finance/periods/00000000-0000-4000-8000-000000000001/close').send({});
    expect(r.status).toBe(401); expect(r.body.error.code).toBe('AUTH_REQUIRED');
  });
});
