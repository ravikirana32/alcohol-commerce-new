import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
describe('P638 Distributor Portal HTTP boundary',()=>{
 it('rejects unauthenticated distributor profile reads',async()=>{const r=await request(app).get('/api/v1/distributor-portal/profile');expect(r.status).toBe(401);});
 it('rejects unauthenticated distributor profile writes',async()=>{const r=await request(app).put('/api/v1/distributor-portal/profile').send({publicName:'Demo Distributor'});expect(r.status).toBe(401);});
 it('rejects unauthenticated platform distributor review',async()=>{const r=await request(app).post('/api/v1/platform/distributor-portal/00000000-0000-4000-8000-000000000101/review').send({decision:'VERIFIED',reviewReference:'REV-638',reviewNote:'Verified'});expect(r.status).toBe(401);});
 it('rejects unauthenticated platform assignment reads, writes and revocation',async()=>{
  const assignments=await request(app).get('/api/v1/platform/distributor-portal/00000000-0000-4000-8000-000000000101/assignments');
  const outlets=await request(app).get('/api/v1/platform/distributor-portal/outlets');
  const create=await request(app).post('/api/v1/platform/distributor-assignments').send({distributorOrganisationId:'00000000-0000-4000-8000-000000000101',outletId:'00000000-0000-4000-8000-000000000102'});
  const revoke=await request(app).post('/api/v1/platform/distributor-portal/00000000-0000-4000-8000-000000000101/assignments/00000000-0000-4000-8000-000000000103/revoke').send({reason:'No longer required'});
  expect(assignments.status).toBe(401);expect(outlets.status).toBe(401);expect(create.status).toBe(401);expect(revoke.status).toBe(401);
 });
 it('rejects unauthenticated outlet and order reads',async()=>{const a=await request(app).get('/api/v1/distributor-portal/outlets');const b=await request(app).get('/api/v1/distributor-portal/orders');expect(a.status).toBe(401);expect(b.status).toBe(401);});
});
