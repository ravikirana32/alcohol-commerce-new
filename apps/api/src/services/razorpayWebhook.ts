import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const RAZORPAY_WEBHOOK_EVENTS = new Set([
  'payment.authorized',
  'payment.captured',
  'payment.failed',
  'order.paid',
  'refund.created',
  'refund.processed',
  'refund.failed',
  'payment.dispute.created'
]);

export function verifyRazorpayWebhookSignature(
  rawBody: Buffer,
  providedSignature: string,
  webhookSecret: string
): boolean {
  if (!Buffer.isBuffer(rawBody) || rawBody.length === 0 || !providedSignature || !webhookSecret) return false;
  if (!/^[a-f0-9]{64}$/i.test(providedSignature)) return false;
  const expected = createHmac('sha256', webhookSecret).update(rawBody).digest();
  const supplied = Buffer.from(providedSignature, 'hex');
  return supplied.length === expected.length && timingSafeEqual(expected, supplied);
}

export function hashWebhookPayload(rawBody: Buffer): string {
  return createHash('sha256').update(rawBody).digest('hex');
}

export function parseRazorpayWebhookPayload(rawBody: Buffer): {
  event: string;
  payload: Record<string, unknown>;
} | null {
  try {
    const parsed: unknown = JSON.parse(rawBody.toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const value = parsed as Record<string, unknown>;
    if (typeof value.event !== 'string' || !value.event.trim()) return null;
    if (!value.payload || typeof value.payload !== 'object' || Array.isArray(value.payload)) return null;
    return { event: value.event, payload: value.payload as Record<string, unknown> };
  } catch {
    return null;
  }
}
