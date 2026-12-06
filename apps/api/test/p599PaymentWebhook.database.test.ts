import { randomUUID, createHmac } from 'node:crypto';
import type { Express } from 'express';
import pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const databaseUrl = process.env.P599_WEBHOOK_TEST_DATABASE_URL;
const parsed = databaseUrl ? new URL(databaseUrl) : null;
const databaseName = parsed?.pathname.replace(/^\/+/, '').toLowerCase() ?? '';
if (databaseUrl && (
  !['postgres:', 'postgresql:'].includes(parsed?.protocol ?? '')
  || !['localhost', '127.0.0.1', '::1'].includes(parsed?.hostname ?? '')
  || !/(^|_)test($|_)/.test(databaseName)
)) {
  throw new Error('P599_WEBHOOK_TEST_DATABASE_URL must target a loopback PostgreSQL database whose name contains a test segment');
}

const secret = 'p599-webhook-database-test-secret';
let app: Express;
let pool: pg.Pool;

describe.skipIf(!databaseUrl)('P599 Razorpay webhook database integration', () => {
  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl!;
    process.env.RAZORPAY_WEBHOOK_SECRET = secret;
    const [api, database] = await Promise.all([
      import('../src/app.js'),
      import('../src/db/pool.js')
    ]);
    app = api.app;
    pool = database.pool;
    await pool.query('SELECT 1 FROM p599_payment_webhook_inbox LIMIT 0');
  });

  afterAll(async () => {
    if (pool) {
      await pool.query("DELETE FROM p599_payment_webhook_inbox WHERE provider='razorpay' AND provider_event_id LIKE 'p599-test-%'");
      await pool.end();
    }
  });

  it('persists one row for concurrent duplicate deliveries', async () => {
    const eventId = `p599-test-${randomUUID()}`;
    const body = Buffer.from(JSON.stringify({
      entity: 'event',
      event: 'payment.captured',
      payload: { payment: { entity: { id: 'pay_test_db', order_id: 'order_test_db' } } }
    }));
    const signature = createHmac('sha256', secret).update(body).digest('hex');
    const deliver = () => request(app).post('/api/v1/payments/provider-webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-event-id', eventId)
      .set('x-razorpay-signature', signature)
      .send(body);

    const responses = await Promise.all([deliver(), deliver()]);
    expect(responses.map(response => response.status).sort()).toEqual([200, 202]);
    const stored = await pool.query(
      `SELECT COUNT(*)::int AS count FROM p599_payment_webhook_inbox
        WHERE provider='razorpay' AND provider_event_id=$1`,
      [eventId]
    );
    expect(stored.rows[0].count).toBe(1);
  });

  it('rejects an event id reused with a different payload', async () => {
    const eventId = `p599-test-${randomUUID()}`;
    const first = Buffer.from(JSON.stringify({
      entity: 'event', event: 'payment.captured', payload: { payment: { entity: { id: 'pay_a' } } }
    }));
    const second = Buffer.from(JSON.stringify({
      entity: 'event', event: 'payment.failed', payload: { payment: { entity: { id: 'pay_b' } } }
    }));
    const deliver = (body: Buffer) => request(app).post('/api/v1/payments/provider-webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-event-id', eventId)
      .set('x-razorpay-signature', createHmac('sha256', secret).update(body).digest('hex'))
      .send(body);

    expect((await deliver(first)).status).toBe(202);
    const conflict = await deliver(second);
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe('WEBHOOK_EVENT_ID_PAYLOAD_CONFLICT');
  });
});
