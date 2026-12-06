import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  hashWebhookPayload,
  parseRazorpayWebhookPayload,
  verifyRazorpayWebhookSignature
} from './razorpayWebhook.js';

describe('P599 Razorpay webhook verification', () => {
  const secret = 'local-test-webhook-secret';
  const body = Buffer.from(JSON.stringify({
    entity: 'event',
    event: 'payment.captured',
    payload: { payment: { entity: { id: 'pay_test123', order_id: 'order_test123' } } }
  }));

  it('accepts a valid HMAC over the exact raw request bytes', () => {
    const signature = createHmac('sha256', secret).update(body).digest('hex');
    expect(verifyRazorpayWebhookSignature(body, signature, secret)).toBe(true);
  });

  it('rejects a modified body', () => {
    const signature = createHmac('sha256', secret).update(body).digest('hex');
    expect(verifyRazorpayWebhookSignature(Buffer.from(`${body.toString()} `), signature, secret)).toBe(false);
  });

  it('rejects malformed signatures and missing secrets', () => {
    expect(verifyRazorpayWebhookSignature(body, 'bad', secret)).toBe(false);
    expect(verifyRazorpayWebhookSignature(body, 'a'.repeat(64), '')).toBe(false);
  });

  it('parses only object payloads with a named event and payload object', () => {
    expect(parseRazorpayWebhookPayload(body)?.event).toBe('payment.captured');
    expect(parseRazorpayWebhookPayload(Buffer.from('{'))).toBeNull();
    expect(parseRazorpayWebhookPayload(Buffer.from('[]'))).toBeNull();
    expect(parseRazorpayWebhookPayload(Buffer.from('{"event":"x"}'))).toBeNull();
  });

  it('hashes exact payload bytes for duplicate conflict detection', () => {
    expect(hashWebhookPayload(body)).not.toBe(hashWebhookPayload(Buffer.from(`${body.toString()} `)));
  });
});
