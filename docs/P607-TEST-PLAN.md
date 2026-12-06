# P607 Test Plan

1. Run `npm run verify:p607`.
2. Run `node scripts/check-typescript-syntax.mjs`.
3. Run `python3 scripts/verify-migrations.py`.
4. Apply migration 281 on a clean PostgreSQL database and upgrade from P606.
5. Create OPEN and DISPUTED supplier invoices with PURCHASE source postings and posted journals; verify included subledger amounts.
6. Verify missing source posting, rejected posting, missing journal, DRAFT journal and AP amount mismatch findings.
7. Verify missing GRN and missing MATCHED invoice match findings.
8. Verify PART_PAID is reported unsupported and not silently treated as fully open.
9. Verify mapping missing/inactive/non-postable produces an exception.
10. Verify cross-tenant history/detail isolation and finance:view/manage permissions.
11. Verify append-only trigger rejects UPDATE and DELETE.
12. Finance/CA acceptance for AP control account and gross amount semantics.
