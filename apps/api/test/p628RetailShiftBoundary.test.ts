import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';

describe('P628 retail checkout and cashier shift boundary', () => {
  it('requires authentication before retail checkout validation', async () => {
    const response = await request(app).post('/api/v1/retail/sales').send({});
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('AUTH_REQUIRED');
  });
  it('requires authentication before opening a cashier shift', async () => {
    const response = await request(app).post('/api/v1/shifts/open').send({});
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('AUTH_REQUIRED');
  });
  it('requires authentication before reading retail sales', async () => {
    const response = await request(app).get('/api/v1/retail/sales');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('AUTH_REQUIRED');
  });
});
