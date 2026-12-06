# P599 — Payment Provider Webhook Inbox and Idempotent Intake

## Objective
Add a durable, signature-verified Razorpay webhook inbox without allowing an unaudited webhook request to post financial transactions.

## Implemented
- Preserves exact raw request bytes on `/api/v1/payments/provider-webhooks/*` before JSON parsing.
- Verifies `X-Razorpay-Signature` using HMAC-SHA256 and `RAZORPAY_WEBHOOK_SECRET` with constant-time comparison.
- Requires a bounded provider event ID (`X-Razorpay-Event-Id`).
- Validates JSON object shape and supported event types.
- Persists verified events in `p599_payment_webhook_inbox`.
- Enforces provider/event uniqueness and payload SHA-256.
- Returns idempotent success for exact duplicate deliveries.
- Rejects a reused event ID with different event/payload content.
- Adds helper unit tests, route API tests, and a static phase verifier.
- Adds the migration as `273_p599_payment_webhook_inbox.sql`.

## Deliberate safety boundary
P599 only accepts and durably records verified webhook events. It does not automatically mark a bar ticket paid, create tender allocations, issue refunds, or post journals from webhook content. Existing server-side payment verification and reconciliation remain authoritative. A separately accepted worker and financial transition policy are required before asynchronous event processing is enabled.

## Configuration
Set `RAZORPAY_WEBHOOK_SECRET` in the deployment secret store. Do not commit the value. For local testing, use a dedicated Razorpay test-mode webhook secret. Live mode remains disabled by default.

## Endpoint
`POST /api/v1/payments/provider-webhooks/razorpay`

Headers:
- `Content-Type: application/json`
- `X-Razorpay-Signature`
- `X-Razorpay-Event-Id`

Supported event types:
- `payment.authorized`
- `payment.captured`
- `payment.failed`
- `order.paid`
- `refund.created`
- `refund.processed`
- `refund.failed`
- `payment.dispute.created`

Responses:
- `202`: new verified event persisted.
- `200`: exact duplicate already persisted.
- `400`: missing/invalid event ID or malformed body.
- `401`: signature invalid.
- `409`: event ID reused with different content.
- `415`: raw body not available.
- `422`: unsupported event type.
- `503`: webhook secret unavailable or persistence unavailable.

## Remaining P599 acceptance
- Apply migration on clean and upgrade databases.
- Execute API tests with installed dependencies.
- Execute provider sandbox webhook delivery/retry/replay tests.
- Verify reverse proxy preserves raw request bytes and headers.
- Verify event retention, encryption-at-rest and operational alerting.
- No live payment capture or automatic financial posting is enabled by this phase.
