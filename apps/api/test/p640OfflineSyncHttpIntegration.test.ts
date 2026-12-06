import {describe,it,expect} from 'vitest';
import request from 'supertest';
import {app} from '../src/app.js';
describe('P640 offline sync HTTP authentication boundary',()=>{
 it('rejects unauthenticated sync batch intake through Express',async()=>{const r=await request(app).post('/api/v1/offline/sync-batches').send({batchId:'00000000-0000-4000-8000-000000000101',deviceId:'00000000-0000-4000-8000-000000000102',outletId:'00000000-0000-4000-8000-000000000103',events:[{eventId:'offline-event-001',sequence:1,type:'DEVICE_DIAGNOSTIC',payload:{}}]});expect(r.status).toBe(401);});
 it('rejects unauthenticated sync batch listing through Express',async()=>{const r=await request(app).get('/api/v1/offline/sync-batches');expect(r.status).toBe(401);});
 it('rejects unauthenticated device enrolment through Express',async()=>{const r=await request(app).post('/api/v1/offline/devices').send({deviceId:'00000000-0000-4000-8000-000000000102',outletId:'00000000-0000-4000-8000-000000000103',label:'POS device'});expect(r.status).toBe(401);});
});
