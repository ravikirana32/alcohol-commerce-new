import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';

describe('P632 supplier payable API authentication boundary',()=>{
 it('requires authentication to read supplier payment register',async()=>{
  const r=await request(app).get('/api/v1/procurement/supplier-payments');expect(r.status).toBe(401);expect(r.body.error.code).toBe('AUTH_REQUIRED');
 });
 it('requires authentication to create supplier payment drafts',async()=>{
  const r=await request(app).post('/api/v1/procurement/supplier-payments').send({});expect(r.status).toBe(401);expect(r.body.error.code).toBe('AUTH_REQUIRED');
 });
 it('requires authentication before payment approval',async()=>{
  const r=await request(app).post('/api/v1/procurement/supplier-payments/00000000-0000-4000-8000-000000000001/approve').send({});expect(r.status).toBe(401);expect(r.body.error.code).toBe('AUTH_REQUIRED');
 });
 it('requires authentication before payment rejection',async()=>{
  const r=await request(app).post('/api/v1/procurement/supplier-payments/00000000-0000-4000-8000-000000000001/reject').send({reason:'No'});expect(r.status).toBe(401);expect(r.body.error.code).toBe('AUTH_REQUIRED');
 });
 it('requires authentication before payment posting',async()=>{
  const r=await request(app).post('/api/v1/procurement/supplier-payments/00000000-0000-4000-8000-000000000001/post').send({});expect(r.status).toBe(401);expect(r.body.error.code).toBe('AUTH_REQUIRED');
 });
 it('requires authentication before applying a posted advance',async()=>{
  const r=await request(app).post('/api/v1/procurement/supplier-payments/00000000-0000-4000-8000-000000000001/allocations').send({});expect(r.status).toBe(401);expect(r.body.error.code).toBe('AUTH_REQUIRED');
 });
 it('requires authentication to read AP ageing',async()=>{
  const r=await request(app).get('/api/v1/procurement/accounts-payable/ageing');expect(r.status).toBe(401);expect(r.body.error.code).toBe('AUTH_REQUIRED');
 });
});
