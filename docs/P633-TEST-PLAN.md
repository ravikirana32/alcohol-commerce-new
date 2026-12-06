# P633 test plan and evidence

## Static checks executed

- P633 static payment orchestration verifier.
- Historical P600–P633 phase verifiers where present.
- P624 feature-matrix verifier.
- TypeScript syntax scan.
- Ordered SQL migration static verifier.
- ZIP integrity and SHA-256 verification.

## Added automated test source

`apps/api/src/services/paymentOrchestrationPolicy.test.ts` covers:
- settlement item gross matching header gross;
- settlement item fees matching header fees;
- mismatch rejection;
- remaining tender balance after partial allocations;
- exact remaining amount acceptance;
- over-allocation and non-positive tender rejection.

## Required runtime acceptance (not run)

1. Execute migration 295 on a clean PostgreSQL database and upgrade from P632; verify rerun, checksum, trigger, unique index and rollback behavior.
2. Concurrently register partial tenders against one retail sale and one bar ticket; prove aggregate tender amount never exceeds grand total.
3. Retry same idempotency key and payload; expect replay. Reuse key with changed amount/source/method; expect conflict.
4. Verify duplicate provider transaction ID cannot be attached to another tender in the same organisation.
5. Verify cross-tenant sale/ticket/outlet IDs are not discoverable or allocatable.
6. Test cash/provider-reference restrictions and pending non-cash reference pairing.
7. Import exact settlement twice; expect idempotent replay. Reuse same settlement reference with changed header/item payload; expect conflict.
8. Test settlement gross/fee/net mismatches, duplicate transaction IDs, empty/oversized item arrays and cent rounding boundaries.
9. Execute signed Razorpay webhook tests against PostgreSQL for duplicate event IDs, changed payload hashes, invalid signatures and event replay.
10. Complete browser flows for partial tender registration, settlement import, match, bank statement reconciliation, refunds and chargeback review.
11. Run Vitest, semantic typecheck, production build, PostgreSQL integration and Playwright E2E on a provisioned runner.

**Evidence statement:** Added test source and static checks do not constitute runtime, browser, provider sandbox or financial acceptance.
