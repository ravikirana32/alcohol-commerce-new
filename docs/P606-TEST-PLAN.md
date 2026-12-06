# P606 test plan

## Static checks completed
- `node scripts/verify-p606-tax-reconciliation.mjs` — 12/12 checks passed.
- `node scripts/check-typescript-syntax.mjs` — 313 files, 0 diagnostics.
- `python3 scripts/verify-migrations.py` — 280 ordered migrations passed static validation.

## Required runtime acceptance (not executed in this phase)
1. Apply migration 280 to a clean PostgreSQL database and upgrade a database at migration 279.
2. Seed two organisations with distinct mappings, sales, bar tickets, tax snapshots, source postings and journals.
3. Verify clean retail and bar cases; header/line mismatch; missing snapshot; altered snapshot fixture (using isolated test DB before immutability trigger); missing source posting; missing journal; draft journal; posted tax mismatch.
4. Verify missing, ambiguous, inactive, non-postable and non-liability mappings.
5. Verify organisation A cannot list or retrieve organisation B runs; verify roles without finance permissions are denied.
6. Verify append-only run evidence rejects UPDATE and DELETE.
7. Exercise refund, void, procurement, offline and multi-jurisdiction cases to document current exclusions and expected limitations.
8. Run Vitest/API/browser acceptance, concurrency and performance tests; obtain Finance/CA sign-off.

## Release status
Static checks only. PostgreSQL, Vitest, authenticated API, tenant-isolation, browser and Finance/CA acceptance remain pending. Production NO-GO.
