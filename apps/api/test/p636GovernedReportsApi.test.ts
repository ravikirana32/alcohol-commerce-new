import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';

describe('P636 governed reports API authentication boundary', () => {
  it('requires authentication before listing saved report definitions', async () => {
    const r = await request(app).get('/api/v1/reports/governance/saved');
    expect(r.status).toBe(401);
    expect(r.body.error.code).toBe('AUTH_REQUIRED');
  });
  it('requires authentication before executing an ad-hoc governed report', async () => {
    const r = await request(app).post('/api/v1/reports/governance/run').send({ reportCode:'SALES_TREND', from:'2026-01-01', to:'2026-01-31' });
    expect(r.status).toBe(401);
    expect(r.body.error.code).toBe('AUTH_REQUIRED');
  });
  it('requires authentication before exporting report evidence', async () => {
    const r = await request(app).post('/api/v1/reports/governance/export-evidence').send({ reportCode:'SALES_TREND', from:'2026-01-01', to:'2026-01-31', rows:[{forged:true}] });
    expect(r.status).toBe(401);
    expect(r.body.error.code).toBe('AUTH_REQUIRED');
  });
  it('requires authentication before executing a saved report', async () => {
    const r = await request(app).post('/api/v1/reports/governance/saved/00000000-0000-4000-8000-000000000001/run').send({ from:'2026-01-01', to:'2026-01-31' });
    expect(r.status).toBe(401);
    expect(r.body.error.code).toBe('AUTH_REQUIRED');
  });
});
