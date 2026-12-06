# P609 Test Plan

1. Run `npm run verify:p609`.
2. Run `node scripts/check-typescript-syntax.mjs`.
3. Run `python3 scripts/verify-migrations.py`.
4. Apply migration 283 on clean PostgreSQL and upgrade from P608.
5. Verify dashboard returns organisation-scoped P603-P608 stored run summaries and disposition counts.
6. Verify exception register phase filter, bounds and finding indexes.
7. Request disposition for valid finding and reject invalid phase/run/index.
8. Verify requester cannot approve/reject own request.
9. Verify second actor can decide once; duplicate decision is rejected.
10. Verify request immutable fields cannot change and status can only transition once.
11. Verify decision UPDATE/DELETE are rejected.
12. Verify finance:view/manage permission checks and cross-tenant isolation.
13. Finance UAT: ensure approved disposition is not mistaken for resolved/corrected accounting exception.
