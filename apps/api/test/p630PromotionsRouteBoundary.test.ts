import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';

describe('P630 promotion API authentication boundary', () => {
  it('requires authentication to list promotion rules', async () => {
    const response = await request(app).get('/api/v1/catalogue/promotions');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('AUTH_REQUIRED');
  });
  it('requires authentication before creating a promotion', async () => {
    const response = await request(app).post('/api/v1/catalogue/promotions').send({ code:'SAVE10', name:'Ten percent', discountType:'PERCENT', discountValue:1000 });
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('AUTH_REQUIRED');
  });
  it('requires authentication before previewing a promotion', async () => {
    const response = await request(app).post('/api/v1/catalogue/promotions/SAVE10/preview').send({});
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('AUTH_REQUIRED');
  });
  it('requires authentication before changing promotion status', async () => {
    const response = await request(app).patch('/api/v1/catalogue/promotions/00000000-0000-4000-8000-000000000001/status').send({ status:'ACTIVE', reason:'Approved by manager' });
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('AUTH_REQUIRED');
  });
});
