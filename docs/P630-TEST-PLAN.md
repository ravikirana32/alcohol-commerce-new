# P630 Test Plan and Results

## Automated source tests added

`apps/api/src/services/promotionEngine.test.ts` covers:
- percentage and fixed discount arithmetic in minor units and discount caps;
- product eligibility and non-eligible line protection;
- expired and paused promotion rejection;
- minimum spend and channel restrictions;
- outlet-timezone weekday evaluation across a UTC date boundary;
- unsafe quantity precision and exhausted redemption caps.

## API and browser test source added

- `apps/api/test/p630PromotionsRouteBoundary.test.ts` checks unauthenticated list/create/preview/status endpoints fail closed with 401.
- `tests/frontend/p630-promotions.spec.ts` covers manager navigation and draft creation with a mocked API. It is browser test source only; Playwright was not executed.

## Static verifier

Run: `node scripts/verify-p630-catalogue-promotions.mjs`

Checks migration constraints, tenant-scoped routes, permissions, preview-only boundary, schedule/eligibility arithmetic, Express mount, UI navigation and effective-dated price overlap guard.

## P630 execution results

- P630 static verifier: **14/14 passed** (`reports/P630-STATIC-VERIFICATION.txt`).
- P624 feature-matrix regression: **24/24 passed** (`reports/P630-P624-MATRIX-REGRESSION.txt`).
- Historical P600–P629 verifier scripts: **30 passed, 0 failed** (`reports/P630-REGRESSION-VERIFICATION.txt`).
- Promotion engine direct Node smoke test: **6/6 scenarios passed** (percentage arithmetic, cap, category eligibility, and negative status/schedule/redemption cases).
- TypeScript syntax transpilation: **328 files, 0 diagnostics** (`reports/P630-TYPESCRIPT-SYNTAX.txt`).
- Ordered SQL migration static scan: **292 migrations passed** (`reports/P630-MIGRATION-STATIC-VERIFICATION.txt`).
- P585 release gate policy: **13 gates, 0 passed, 13 unresolved** (`reports/P630-P585-SAFETY-GATE-VERIFICATION.txt`).

## Not claimed as passed

- Vitest API/unit suites: attempted, but `vitest` executable is not installed (`reports/P630-VITEST-ATTEMPT.txt`, `reports/P630-API-TEST-ATTEMPT.txt`).
- PostgreSQL install/upgrade and authenticated API-to-PostgreSQL E2E: not run; no disposable DB runtime was available.
- Concurrent promotion/price scheduling: test source and locking implementation exist, but live concurrency not run.
- Playwright browser E2E: attempted, but Playwright CLI is not installed (`reports/P630-PLAYWRIGHT-ATTEMPT.txt`).
- Semantic typecheck and production build: attempted but failed because dependencies/type declarations are absent (`reports/P630-TYPECHECK-ATTEMPT.txt`, `reports/P630-BUILD-ATTEMPT.txt`).
- Business/tax/finance approval: not performed.
