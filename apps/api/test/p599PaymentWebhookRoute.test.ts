import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash, createHmac } from 'node:crypto';
import express from 'express';
import request from 'supertest';

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('../src/db/pool.js', () => ({ pool: { query } }));

import { paymentProviderWebhooksRouter } from '../src/routes/paymentProviderWebhooks.js';

function buildApp() {
  const app = express();
  app.use('/api/v1', express.raw({ type: 'application/json' }));
  app.use('/api/v1', paymentProviderWebhooksRouter);
  return app;
}

describe('P599 Razorpay provider webhook API', () => {
  const secret = 'p599-test-secret';
  const body = Buffer.from(JSON.stringify({
    entity: 'event',
    event: 'payment.captured',
    payload: { payment: { entity: { id: 'pay_test', order_id: 'order_test' } } }
  }));

  beforeEach(() => {
    query.mockReset();
    process.env.RAZORPAY_WEBHOOK_SECRET = secret;
  });

  it('rejects invalid signatures before persistence', async () => {
    const response = await request(buildApp()).post('/api/v1/payments/provider-webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-event-id', 'evt_001')
      .set('x-razorpay-signature', '0'.repeat(64))
      .send(body);
    expect(response.status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });

  it('persists a verified supported event and returns 202', async () => {
    query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 'inbox-1', processing_status: 'RECEIVED' }] });
    const signature = createHmac('sha256', secret).update(body).digest('hex');
    const response = await request(buildApp()).post('/api/v1/payments/provider-webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-event-id', 'evt_001')
      .set('x-razorpay-signature', signature)
      .send(body);
    expect(response.status).toBe(202);
    expect(response.body.data.status).toBe('RECEIVED');
  });

  it('returns 200 for an exact duplicate event', async () => {
    query.mockResolvedValueOnce({ rowCount: 0, rows: [] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{
        id: 'inbox-1', event_type: 'payment.captured',
        payload_sha256: createHash('sha256').update(body).digest('hex'),
        processing_status: 'RECEIVED'
      }] });
    const signature = createHmac('sha256', secret).update(body).digest('hex');
    const response = await request(buildApp()).post('/api/v1/payments/provider-webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-event-id', 'evt_001')
      .set('x-razorpay-signature', signature)
      .send(body);
    expect(response.status).toBe(200);
    expect(response.body.idempotentReplay).toBe(true);
  });


  it('rejects a missing or malformed provider event id', async () => {
    const signature = createHmac('sha256', secret).update(body).digest('hex');
    const response = await request(buildApp()).post('/api/v1/payments/provider-webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', signature)
      .send(body);
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('WEBHOOK_EVENT_ID_INVALID');
  });

  it('rejects unsupported event types after signature verification', async () => {
    const unsupported = Buffer.from(JSON.stringify({ event: 'unknown.event', payload: {} }));
    const signature = createHmac('sha256', secret).update(unsupported).digest('hex');
    const response = await request(buildApp()).post('/api/v1/payments/provider-webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-event-id', 'evt_unknown')
      .set('x-razorpay-signature', signature)
      .send(unsupported);
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('WEBHOOK_EVENT_UNSUPPORTED');
    expect(query).not.toHaveBeenCalled();
  });

  it('fails closed when the webhook secret is not configured', async () => {
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    const response = await request(buildApp()).post('/api/v1/payments/provider-webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-event-id', 'evt_002')
      .send(body);
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('RAZORPAY_WEBHOOK_NOT_CONFIGURED');
    expect(query).not.toHaveBeenCalled();
  });

  it('rejects a reused event id with a different payload', async () => {
    query.mockResolvedValueOnce({ rowCount: 0, rows: [] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{
        id: 'inbox-1', event_type: 'payment.captured',
        payload_sha256: 'f'.repeat(64), processing_status: 'RECEIVED'
      }] });
    const signature = createHmac('sha256', secret).update(body).digest('hex');
    const response = await request(buildApp()).post('/api/v1/payments/provider-webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-event-id', 'evt_001')
      .set('x-razorpay-signature', signature)
      .send(body);
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('WEBHOOK_EVENT_ID_PAYLOAD_CONFLICT');
  });
});
