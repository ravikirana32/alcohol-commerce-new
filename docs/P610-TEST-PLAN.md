# P610 Test Plan
1. `npm run verify:p610`
2. `node scripts/check-typescript-syntax.mjs`
3. `python3 scripts/verify-migrations.py`
4. Apply migration 284 on clean PostgreSQL and upgrade from P609.
5. Test close with clean runs, exception runs, missing runs, pending disposition and approved/rejected waiver.
6. Verify a waiver for an older run does not waive a newer run.
7. Verify maker cannot review own waiver and reviewer can decide only once.
8. Verify waiver review fails after period is closed.
9. Verify close evidence hash and tenant scoping.
10. Verify existing trial balance, payment and cost blockers still work.
11. Verify no source reconciliation findings or journals are changed by waiver/close review.
12. Complete Finance UAT for date-window policy and waiver governance.
