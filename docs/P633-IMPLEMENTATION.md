# P633 — Payment orchestration, settlement, refunds and chargebacks

**Version:** 0.633.0-dev  
**Baseline:** P513–P632 cumulative v0.632.0-dev

## Scope delivered

P633 strengthens the existing payment lifecycle and reconciliation foundation rather than introducing a second payment subsystem.

1. Tender allocation registration now requires an organisation-scoped idempotency key and stores a SHA-256 request fingerprint.
2. Retail sale/bar ticket rows are locked before computing remaining payable value. Concurrent partial tender registrations for the same source therefore serialize at the source row.
3. Tender allocation is capped at the source `grand_total` after subtracting existing non-failed/non-refunded allocations.
4. Non-cash tender registration cannot be marked confirmed directly. Provider confirmation continues to require settlement matching. Pending provider payments require a provider and transaction reference pair; partial pairs are rejected.
5. Cash tender registration rejects provider references and unsupported pending/confirmed states.
6. Settlement import validates item gross and fee totals against the settlement header, in addition to gross less fees equalling net.
7. Settlement imports are idempotent for an exact normalized payload. Reusing a provider/reference with changed content returns `SETTLEMENT_REFERENCE_PAYLOAD_CONFLICT`.
8. Provider identity is normalized to lowercase when importing and looking up settlement batches.
9. Migration 295 adds tender idempotency/fingerprint evidence and settlement import fingerprints. Tender idempotency evidence is immutable after creation.
10. Added pure policy tests for settlement reconciliation and tender over-allocation.

## Safety boundary

- This phase does not dispatch provider capture, refund, reversal or bank-transfer instructions.
- Razorpay live credentials remain gated by `PAYMENT_LIVE_MODE=true` and `NODE_ENV=production`; this is not a certification or activation instruction.
- Signed webhook intake records verified evidence only. It does not post payment or GL transactions.
- Settlement matching and bank confirmation are reconciliation evidence, not a bank instruction.
- Refund workflows remain governed by the existing retail/bar approval and idempotency controls; external refund dispatch remains out of scope.
- No GL journal is posted in P633. Balanced payment/fee/refund/chargeback journals are P634 work.

## Known limitations

- Existing tender allocations created before migration 295 have no idempotency key/fingerprint; they remain readable and are not backfilled with invented keys.
- The source-total cap counts allocations in states other than FAILED/REFUNDED. Business acceptance must confirm treatment of disputed/chargebacked tenders and partial refunds.
- Settlement matching is still based on provider transaction reference and gross amount. Fee allocation, currency conversion, partial captures, multiple captures and partial refunds need provider-specific acceptance.
- The webhook inbox remains evidence-only; ordered event processing, retry worker and dead-letter operations are not implemented here.
- Runtime PostgreSQL, Vitest and browser tests were not executed in this environment.
