# P636 — Reporting, dashboards, exports and scheduled analytics

## Scope and baseline
- Baseline: P513–P635 cumulative, version `0.635.0-dev`.
- Delivery version: `0.636.0-dev`.
- P636 extends the existing P581 saved-report/execution-evidence model, P539 analytics endpoints, P579 regulatory reporting and existing Reports workspace. It does not create a duplicate reporting subsystem.

## Delivered
1. Added a server-authored governed report executor for `SALES_OVERVIEW`, `SALES_TREND`, `TOP_PRODUCTS`, `INVENTORY_MOVEMENTS` and `FINANCE_PNL`.
2. Added direct execution `POST /api/v1/reports/governance/run` and saved report execution `POST /api/v1/reports/governance/saved/:id/run`.
3. Every execution validates date range and organisation-owned outlet; saved execution checks organisation ownership and ACTIVE status.
4. Query results are generated on the server. The export-evidence API no longer accepts client-supplied report rows.
5. Execution evidence stores row count, summary metadata, report basis and SHA-256 hash over report code, date range, outlet and source rows.
6. Reports workspace now displays inventory movement summaries and posted-journal P&L alongside sales metrics and provides evidence-backed CSV export.
7. Added unit, API boundary and browser test sources plus a P636 static verifier.

## Evidence and limitations
- The finance P&L report is based only on POSTED journal entries; it is not certified complete until all source-to-GL posting and accountant review are completed.
- Inventory movement quantities are not inventory valuation or COGS.
- Sales totals are gross POS totals, not necessarily accounting revenue.
- Existing saved schedule fields remain configuration only. No scheduler, email delivery, retry worker, timezone/DST execution, or background job is activated in this phase.
- Exports are CSV/JSON operational exports, not statutory submissions. XLSX/PDF rendering and regulator acknowledgements remain open.
- Browser tests are test source; they are not claimed as executed unless a Playwright run report confirms it.

## Verification
Run:
- `node scripts/verify-p636-reporting.mjs`
- `npm run check:syntax`
- `python3 scripts/verify-migrations.py`
- `npm run test --workspace @acp/api -- --run src/services/governedReportExecution.test.ts test/p636GovernedReportsRouteBoundary.test.ts test/p636GovernedReportsApi.test.ts`
- `npm run test:e2e --workspace @acp/web -- tests/frontend/p636-governed-reports.spec.ts`

Runtime PostgreSQL, semantic typecheck, build, Vitest and Playwright outcomes are recorded separately in `reports/P636-RUNTIME-ATTEMPTS.txt`.
