# P619 Test Plan

1. Run `npm run verify:p619`.
2. Verify canonical JSON is independent of object key insertion order and sensitive to array order.
3. Verify evidence POST stores P619 policy/algorithm metadata and uses tenant-scoped fingerprint replay.
4. Verify repeated identical POST requests return the same evidence row; exercise concurrent duplicate submissions against PostgreSQL.
5. Verify replay endpoint:
   - exact source runs and payload return VERIFIED;
   - modified payload/fingerprint returns INTEGRITY_MISMATCH;
   - missing source run returns SOURCE_RUN_MISSING;
   - legacy rows return LEGACY_UNVERSIONED;
   - cross-tenant evidence IDs return 404.
6. Run P618/P617/P616/P615/P614/P613/P612 regression verifiers, TypeScript syntax and migration static checker.
7. Runtime acceptance: clean-install and upgrade migrations, authenticated API, RBAC, tenant isolation, PostgreSQL race tests, production build, browser and Finance UAT.

Expected safety property: verification is read-only and never changes finding or ledger status.
