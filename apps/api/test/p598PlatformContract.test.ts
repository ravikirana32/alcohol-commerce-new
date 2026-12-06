import { afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';

const originalFlags = {
  ai: process.env.AI_FEATURES_ENABLED,
  offline: process.env.OFFLINE_SYNC_ENABLED,
  discovery: process.env.CONSUMER_DISCOVERY_ENABLED,
  payments: process.env.PAYMENT_LIVE_MODE
};

afterEach(() => {
  for (const [key, value] of Object.entries({
    AI_FEATURES_ENABLED: originalFlags.ai,
    OFFLINE_SYNC_ENABLED: originalFlags.offline,
    CONSUMER_DISCOVERY_ENABLED: originalFlags.discovery,
    PAYMENT_LIVE_MODE: originalFlags.payments
  })) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
});

describe('P598 API platform contract', () => {
  it('returns service identity and a version from the root endpoint', async () => {
    const response = await request(app).get('/');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ name: 'Alcohol Commerce Platform API' });
    expect(response.body.version).toMatch(/^0\.598\.0-dev$/);
  });

  it('reports safety-sensitive feature flags as disabled by default', async () => {
    delete process.env.AI_FEATURES_ENABLED;
    delete process.env.OFFLINE_SYNC_ENABLED;
    delete process.env.CONSUMER_DISCOVERY_ENABLED;
    delete process.env.PAYMENT_LIVE_MODE;
    const response = await request(app).get('/api/meta');
    expect(response.status).toBe(200);
    expect(response.body.featureFlags).toEqual({ ai: false, offlineSync: false, consumerDiscovery: false, livePayments: false });
  });

  it('returns liveness without requiring a database query', async () => {
    const response = await request(app).get('/api/health/live');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: 'live', service: 'api' });
  });

  it('adds a generated request id to responses', async () => {
    const response = await request(app).get('/');
    expect(response.headers['x-request-id']).toMatch(/^req-[0-9a-f-]{36}$/);
  });

  it('preserves a valid caller correlation id', async () => {
    const response = await request(app).get('/').set('x-request-id', 'p598-contract-001');
    expect(response.status).toBe(200);
    expect(response.headers['x-request-id']).toBe('p598-contract-001');
  });

  it('rejects malformed correlation ids before route execution', async () => {
    const response = await request(app).get('/').set('x-request-id', 'invalid id');
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_REQUEST_ID');
  });

  it('returns a stable JSON error for unknown API routes', async () => {
    const response = await request(app).get('/api/v1/p598-route-that-does-not-exist');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
    expect(response.body.requestId).toBeTruthy();
  });

  it('normalises malformed JSON into a safe client error', async () => {
    const response = await request(app)
      .post('/api/v1/p598-invalid-json-probe')
      .set('content-type', 'application/json')
      .send('{invalid');
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_JSON');
    expect(response.body.error.message).toBe('Request body must contain valid JSON.');
  });

  it('sets baseline security headers', async () => {
    const response = await request(app).get('/');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBeTruthy();
  });
});
