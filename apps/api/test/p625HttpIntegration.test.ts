import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';

describe('P625 real Express HTTP integration contract', () => {
  it('serves liveness through the actual application middleware stack', async () => {
    const response = await request(app).get('/api/health/live').set('x-request-id', 'p625-live-contract-01');
    expect(response.status).toBe(200);
    expect(response.headers['x-request-id']).toBe('p625-live-contract-01');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-powered-by']).toBeUndefined();
    expect(response.body).toMatchObject({ status: 'live', service: 'api' });
  });
  it('rejects malformed JSON with the request correlation id preserved', async () => {
    const response = await request(app).post('/api/v1/auth/login')
      .set('content-type', 'application/json').set('x-request-id', 'p625-invalid-json-01').send('{bad');
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ error: { code: 'INVALID_JSON' }, requestId: 'p625-invalid-json-01' });
  });
  it('returns structured 404 for an unknown API route', async () => {
    const response = await request(app).get('/api/p625/does-not-exist');
    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ error: { code: 'NOT_FOUND' } });
    expect(response.body.requestId).toBeTruthy();
  });
  it('keeps high-risk feature flags disabled unless explicitly enabled', async () => {
    const previous = Object.fromEntries(['AI_FEATURES_ENABLED','OFFLINE_SYNC_ENABLED','CONSUMER_DISCOVERY_ENABLED','PAYMENT_LIVE_MODE'].map(k => [k, process.env[k]]));
    try {
      for (const key of Object.keys(previous)) delete process.env[key];
      const response = await request(app).get('/api/meta');
      expect(response.body.featureFlags).toEqual({ ai: false, offlineSync: false, consumerDiscovery: false, livePayments: false });
    } finally {
      for (const [key, value] of Object.entries(previous)) value === undefined ? delete process.env[key] : process.env[key] = value;
    }
  });
});
