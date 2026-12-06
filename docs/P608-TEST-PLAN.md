# P608 Test Plan

1. Run `npm run verify:p608`.
2. Run `node scripts/check-typescript-syntax.mjs`.
3. Run `python3 scripts/verify-migrations.py`.
4. Apply migration 282 on a clean PostgreSQL database and upgrade from P607.
5. Verify closed shifts with matching declared/expected cash and one denomination counter.
6. Verify missing close fields, declared/expected variance, missing counts and multiple-counter ambiguity.
7. Verify bank statement lines with matched BANK_CONFIRMED settlement batches and exact amount/currency.
8. Verify unmatched, VARIANCE, ignored, missing batch, non-confirmed batch and currency/amount mismatch cases.
9. Verify inclusive date boundaries and organisation scoping.
10. Verify finance:view/manage permissions and cross-tenant history/detail isolation.
11. Verify append-only trigger rejects UPDATE and DELETE.
12. Finance acceptance of operational cash-close and bank statement evidence semantics.
