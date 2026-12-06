import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
describe('P637 Brand Portal HTTP boundary',()=>{
  it('rejects unauthenticated brand profile access through the real Express app',async()=>{
    const response=await request(app).get('/api/v1/brand-portal/profile');
    expect(response.status).toBe(401);
  });
  it('rejects unauthenticated campaign creation through the real Express app',async()=>{
    const response=await request(app).post('/api/v1/brand-portal/campaigns').send({name:'Campaign',objective:'Objective',outletIds:[]});
    expect(response.status).toBe(401);
  });
  it('rejects unauthenticated platform campaign review through the real Express app',async()=>{
    const response=await request(app).post('/api/v1/platform/brand-portal/campaigns/00000000-0000-4000-8000-000000000101/review').send({decision:'APPROVED',reviewReference:'REV-01',legalApprovalReference:'LEGAL-01'});
    expect(response.status).toBe(401);
  });
});
