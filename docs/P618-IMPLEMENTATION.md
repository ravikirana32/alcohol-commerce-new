# P618 — Criteria compatibility policy and source-specific finding validation

## Delivered
- Inspected the actual P603-P608 finding construction in `apps/api/src/routes/financeAutomation.ts` and documented source-derived payload profiles.
- Added `p618CriteriaCompatibility`: all six phases are `SAME_VERSION_ONLY`; no cross-version pairs are approved.
- Added `p618CompareFindings` and routed both comparison preview and persisted comparison evidence through it.
- Comparison responses now identify policy version P618 and the phase-specific compatibility rule.
- Added fixtures for entity-specific and aggregate/global findings. Aggregate findings without stable entity identifiers remain `NON_COMPARABLE`, even when criteria versions match.
- Added a machine-readable compatibility matrix with explicit `NOT_FINANCE_APPROVED` status.

## Source payload observations
- P603: JOURNAL and ACCOUNT findings use `kind` + `id`.
- P604: settlement findings use `batchId`.
- P605: product and account-specific findings can use `code` + `productId` or `accountId`; mapping, aggregate cost-exception and GL-total findings have no stable entity identifier.
- P606: document findings use `code` + `sourceId`; mapping and aggregate GL variance findings lack a stable entity identifier.
- P607: invoice findings use `code` + `invoiceId`; mapping and aggregate AP variance findings lack a stable entity identifier.
- P608: shift findings use `code` + `shiftId`; bank statement findings use `code` + `statementLineId`.

## Approval and safety
The matrix is provisional and NOT Finance-approved. No cross-version compatibility pair is enabled. Same-version comparison is permitted only through the existing source-specific stable identity rules. Missing identity, unknown phase, missing version, or differing versions remain non-comparable. No reconciliation run, finding, journal, tax snapshot, inventory record, payment, or period-close state is mutated.

## Verification
Run `npm run verify:p618`, `npm run check:syntax`, and `npm run verify:migrations`. Runtime PostgreSQL, authenticated API/tenant isolation, production build, browser and Finance UAT remain separate acceptance activities.
