import { describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import { analyticsRouter } from './analytics.js';

describe('analytics route authorization boundaries', () => {
  const app = express();
  app.use('/api/v1', analyticsRouter);
  app.get('/api/v1/brand-portal/overview', (_req, res) => res.status(200).json({ ok: true }));

  it('does not apply report permissions to routes mounted after analytics', async () => {
    const response = await request(app).get('/api/v1/brand-portal/overview');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
  });

  it('continues to require authentication for report routes', async () => {
    const response = await request(app).get('/api/v1/reports/overview');

    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({ error: { code: 'AUTH_REQUIRED' } });
  });
});
