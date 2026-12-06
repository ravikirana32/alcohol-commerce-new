import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
describe('P639 customer experience HTTP boundaries',()=>{
 it('requires authentication for customer list and create',async()=>{const a=await request(app).get('/api/v1/crm/customers');const b=await request(app).post('/api/v1/crm/customers').send({displayName:'Test',phone:'+919999999999'});expect(a.status).toBe(401);expect(b.status).toBe(401);});
 it('requires authentication for consent, loyalty and privacy mutations',async()=>{const id='00000000-0000-4000-8000-000000000101';const a=await request(app).post(`/api/v1/crm/customers/${id}/consents`).send({purpose:'MARKETING',granted:true,policyVersion:'v1'});const b=await request(app).post(`/api/v1/crm/loyalty/customers/${id}/redeem`).send({points:10,reference:'R-1',idempotencyKey:'p639-redemption-1'});const c=await request(app).post('/api/v1/crm/privacy-requests').send({customerId:id,requestType:'ERASURE'});expect(a.status).toBe(401);expect(b.status).toBe(401);expect(c.status).toBe(401);});
 it('fails closed for public consumer discovery when feature flag is disabled',async()=>{const prior=process.env.CONSUMER_DISCOVERY_ENABLED;delete process.env.CONSUMER_DISCOVERY_ENABLED;const r=await request(app).get('/api/v1/consumer/discovery?jurisdiction=IN-KA');expect(r.status).toBe(200);expect(r.body.enabled).toBe(false);if(prior!==undefined)process.env.CONSUMER_DISCOVERY_ENABLED=prior;});
});
