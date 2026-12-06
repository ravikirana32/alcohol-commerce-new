# P599 — API and Web Acceptance Test Plan

## API unit tests
1. Accept valid HMAC-SHA256 signature over exact raw bytes.
2. Reject body altered by one byte.
3. Reject malformed signature length/characters.
4. Reject missing webhook secret.
5. Parse valid supported event payload.
6. Reject malformed JSON, arrays, missing event and missing payload.
7. Produce deterministic SHA-256 payload fingerprint.

## API route tests
1. Invalid signature is rejected before any database write.
2. Verified supported event is durably inserted and returns 202.
3. Exact duplicate event ID and payload returns 200 with `idempotentReplay=true`.
4. Same event ID with a different payload hash returns 409.
5. Missing/invalid event ID returns 400.
6. Unsupported event returns 422.
7. Missing secret returns 503.
8. Missing raw body returns 415.
9. Database unavailable returns controlled 5xx through central error middleware.
10. Oversized body is rejected by the existing 1 MB parser limit.

## Database integration tests (guarded; requires P599_WEBHOOK_TEST_DATABASE_URL)
1. Migration 273 applies on an empty database (run migration verifier/startup first).
2. Migration 273 applies after migration 272.
3. Unique provider/event constraint rejects concurrent duplicate inserts.
4. Event JSON and payload hash survive process restart.
5. Signature-verified constraint prevents unverified inbox rows.
6. Pending inbox index covers RECEIVED and RETRY statuses.

## Browser/web acceptance
P599 adds no new customer-facing payment UI. Verify:
1. Existing bar-tab Razorpay checkout still creates an order in test mode.
2. Existing checkout verification still fetches provider payment status server-side.
3. Browser retry does not create a second local provider order for the same idempotency key.
4. Webhook callback does not directly change the visible ticket/payment state until the established server-side verification/reconciliation flow confirms it.
5. Payment configuration errors render a safe user-facing failure without exposing credentials.

## Provider sandbox acceptance
- Deliver valid `payment.captured`, `payment.failed`, `refund.processed` test events.
- Deliver exact duplicate events.
- Deliver same event ID with altered payload and valid test signature.
- Deliver invalid signature.
- Simulate timeout and retry.
- Verify no financial ledger mutation is caused by webhook receipt alone.

## Execution status
Test definitions are included. Actual Vitest, Playwright, PostgreSQL migration and Razorpay sandbox execution must be recorded from the user's runtime environment before P599 is accepted.


## Guarded database test execution

Set `P599_WEBHOOK_TEST_DATABASE_URL` to a disposable local PostgreSQL database whose database name contains `test`, after applying all migrations. The test refuses non-loopback hosts and non-test database names.

```bash
npm run test:api:p599
```
