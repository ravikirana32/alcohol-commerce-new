# P624 Test Plan — Traceability Matrix and Documentation Integrity

## Static acceptance cases
1. Matrix JSON parses and has exactly 54 requirement rows.
2. Every requirement ID is unique and non-empty.
3. Every status belongs to the approved status vocabulary.
4. Every row has a target phase or explicit deferred decision.
5. Matrix Markdown and CSV exist and contain the same row count.
6. Product scope applications and core requirements are represented.
7. Every matrix row contains source evidence and a written assessment.
8. P585 release gate manifest remains present and is not silently changed.
9. P624 current phase/version references are consistent across root/docs.
10. Root gap register identifies P624 and uses the current P623/P624 baseline.
11. Future-fix roadmap links to the matrix and planned completion waves.
12. Package and lockfile versions are consistent at 0.624.0-dev.
13. P624 verifier passes all assertions.
14. Historical source files are retained; no API routes, web components or SQL migrations are deleted.

## Executed
- `node scripts/verify-p624-feature-matrix.mjs` — 24/24.
- `node scripts/verify-p600-reconciliation.mjs` through `node scripts/verify-p624-feature-matrix.mjs` — 28/28 phase static verifiers passed.
- `node scripts/check-typescript-syntax.mjs` — 316 files, 0 diagnostics.
- `python3 scripts/verify-migrations.py` — 289 ordered SQL files passed (static only).

## Not run
- Vitest / PostgreSQL runtime.
- Authenticated HTTP-to-database tests.
- Browser E2E and accessibility.
- Semantic TypeScript typecheck and production build.
- Finance, legal, tax, provider or operational acceptance.

A successful P624 verifier validates the inventory/document structure only; it does not prove product workflows.
