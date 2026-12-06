import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';

describe('P627 platform administration HTTP boundary', () => {
  it('keeps the product operating-mode reference public and non-authoritative', async () => {
    const response = await request(app).get('/api/v1/platform/operating-modes');
    expect(response.status).toBe(200);
    expect(response.body.data.map((item: any) => item.code)).toEqual(['RETAIL_ONLY','BAR_ONLY','HYBRID']);
    expect(response.body.note).toMatch(/licence profile/i);
  });
  it('requires authentication for tenant directory', async () => {
    const response = await request(app).get('/api/v1/platform/tenants');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('AUTH_REQUIRED');
  });
  it('requires authentication for subscription plan administration', async () => {
    const response = await request(app).get('/api/v1/platform/plans');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('AUTH_REQUIRED');
  });
  it('does not expose tenant provisioning to unauthenticated callers', async () => {
    const response = await request(app).post('/api/v1/platform/tenants').send({legalName:'Example Retail Pvt Ltd',displayName:'Example Retail',organisationType:'RETAILER',reason:'Initial provisioning'});
    expect(response.status).toBe(401);
  });
});
