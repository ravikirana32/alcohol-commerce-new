import { Router } from 'express';
import { pool } from '../db/pool.js';
import {
  hashWebhookPayload,
  parseRazorpayWebhookPayload,
  RAZORPAY_WEBHOOK_EVENTS,
  verifyRazorpayWebhookSignature
} from '../services/razorpayWebhook.js';

export const paymentProviderWebhooksRouter = Router();

paymentProviderWebhooksRouter.post('/payments/provider-webhooks/razorpay', async (req, res, next) => {
  try {
    if (!Buffer.isBuffer(req.body)) {
      return res.status(415).json({ error: { code: 'RAW_WEBHOOK_BODY_REQUIRED' } });
    }
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() ?? '';
    if (!secret) {
      return res.status(503).json({ error: { code: 'RAZORPAY_WEBHOOK_NOT_CONFIGURED' } });
    }
    const signature = req.header('x-razorpay-signature') ?? '';
    if (!verifyRazorpayWebhookSignature(req.body, signature, secret)) {
      return res.status(401).json({ error: { code: 'WEBHOOK_SIGNATURE_INVALID' } });
    }
    const eventId = req.header('x-razorpay-event-id')?.trim() ?? '';
    if (!eventId || eventId.length > 128 || !/^[A-Za-z0-9._:-]+$/.test(eventId)) {
      return res.status(400).json({ error: { code: 'WEBHOOK_EVENT_ID_INVALID' } });
    }
    const parsed = parseRazorpayWebhookPayload(req.body);
    if (!parsed) return res.status(400).json({ error: { code: 'WEBHOOK_PAYLOAD_INVALID' } });
    if (!RAZORPAY_WEBHOOK_EVENTS.has(parsed.event)) {
      return res.status(422).json({ error: { code: 'WEBHOOK_EVENT_UNSUPPORTED' } });
    }

    const payloadHash = hashWebhookPayload(req.body);
    const inserted = await pool.query(
      `INSERT INTO p599_payment_webhook_inbox
        (provider,provider_event_id,event_type,payload,payload_sha256,signature_verified)
       VALUES('razorpay',$1,$2,$3::jsonb,$4,TRUE)
       ON CONFLICT (provider,provider_event_id) DO NOTHING
       RETURNING id,processing_status`,
      [eventId, parsed.event, req.body.toString('utf8'), payloadHash]
    );
    if (inserted.rowCount) {
      return res.status(202).json({
        data: { inboxId: inserted.rows[0].id, status: inserted.rows[0].processing_status },
        accepted: true
      });
    }

    const existing = await pool.query(
      `SELECT id,event_type,payload_sha256,processing_status
         FROM p599_payment_webhook_inbox
        WHERE provider='razorpay' AND provider_event_id=$1`,
      [eventId]
    );
    if (!existing.rowCount) return res.status(503).json({ error: { code: 'WEBHOOK_PERSISTENCE_UNAVAILABLE' } });
    const prior = existing.rows[0];
    if (prior.payload_sha256 !== payloadHash || prior.event_type !== parsed.event) {
      return res.status(409).json({ error: { code: 'WEBHOOK_EVENT_ID_PAYLOAD_CONFLICT' } });
    }
    return res.status(200).json({
      data: { inboxId: prior.id, status: prior.processing_status },
      accepted: true,
      idempotentReplay: true
    });
  } catch (error) {
    next(error);
  }
});
