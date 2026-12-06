import {describe,it,expect} from 'vitest';
import request from 'supertest';
import {app} from '../src/app.js';
describe('P641 device fleet HTTP authentication boundary',()=>{
 it('rejects unauthenticated fleet inventory through Express',async()=>{const r=await request(app).get('/api/v1/devices/fleet');expect(r.status).toBe(401);});
 it('rejects unauthenticated outlet binding through Express',async()=>{const r=await request(app).post('/api/v1/devices/00000000-0000-4000-8000-000000000101/bind-outlet').send({outletId:'00000000-0000-4000-8000-000000000102',reason:'Approved device transfer'});expect(r.status).toBe(401);});
 it('rejects unauthenticated remote command queue through Express',async()=>{const r=await request(app).post('/api/v1/devices/00000000-0000-4000-8000-000000000101/commands').send({commandType:'FORCE_SYNC',reason:'Operational sync recovery'});expect(r.status).toBe(401);});
});
