# P628 Status

**Version:** 0.628.0-dev  
**Status:** PARTIAL / STATIC VERIFIED

- [x] Retail checkout requires a locked open cashier shift.
- [x] New retail sales persist cashier shift association.
- [x] Idempotent retry remains valid after shift closure.
- [x] Shift reconciliation uses explicit shift association for new sales.
- [x] Historical sales fallback retained.
- [x] Migration 291 added.
- [x] API unauthenticated boundary test source added.
- [x] P628 static verifier added.
- [x] Root gap register, future roadmap, current phase and master matrix updated.
- [ ] PostgreSQL migration/runtime integration.
- [ ] Authenticated API-to-DB checkout/close concurrency and rollback tests.
- [ ] Playwright retail POS and refund E2E.
- [ ] Discounts/promotions (P630).
- [ ] Physical scanner/printer/cash drawer acceptance.
- [ ] Semantic typecheck and production build.

Retail requirement rows RET-001 through RET-004 remain PARTIAL_FLOW. P585 gates remain NOT_RUN. Production remains NO-GO.
