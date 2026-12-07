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
  it('requires authentication for platform overview summaries', async () => {
    const response = await request(app).get('/api/v1/platform/overview');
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
  it('requires authentication for tenant administrator invitations', async () => {
    const response = await request(app).post('/api/v1/platform/tenants/00000000-0000-4000-8000-000000000001/admin-invitations')
      .send({email:'owner@example.test',displayName:'Example Owner',reason:'Approved tenant onboarding'});
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('AUTH_REQUIRED');
  });
  it('requires authentication for tenant member, invitation and audit details', async () => {
    const tenantId = '00000000-0000-4000-8000-000000000001';
    const paths = [
      `/api/v1/platform/tenants/${tenantId}/members`,
      `/api/v1/platform/tenants/${tenantId}/invitations`,
      `/api/v1/platform/tenants/${tenantId}/audit-events`
    ];
    for (const path of paths) {
      const response = await request(app).get(path);
      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('AUTH_REQUIRED');
    }
  });
  it('requires authentication for the standalone member, subscription, billing and support workflows', async () => {
    const tenantId = '00000000-0000-4000-8000-000000000001';
    const caseId = '00000000-0000-4000-8000-000000000002';
    const routes = [
      request(app).get(`/api/v1/platform/tenants/${tenantId}/outlets`),
      request(app).patch(`/api/v1/platform/tenants/${tenantId}/members/${caseId}`).send({ status: 'SUSPENDED', reason: 'Security review requested' }),
      request(app).get(`/api/v1/platform/tenants/${tenantId}/subscriptions`),
      request(app).get(`/api/v1/platform/tenants/${tenantId}/invoices`),
      request(app).get('/api/v1/platform/payment-evidence'),
      request(app).get('/api/v1/platform/support-cases'),
      request(app).post('/api/v1/platform/support-cases').send({ organisationId: tenantId })
    ];
    for (const response of await Promise.all(routes)) {
      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('AUTH_REQUIRED');
    }
  });
});
