# P635 Delivery Report

## Summary
P635 extends the existing P533/P534 tax and excise platform with a controlled statutory invoice evidence register and regulatory export run evidence metadata. Existing tax, excise, licence, dry-day and tax snapshot systems were inspected and reused; no duplicate tax engine or excise rules engine was introduced.

## Files added/changed
- `apps/api/src/db/297_p635_tax_invoice_regulatory_evidence.sql`
- `apps/api/src/services/taxInvoiceEvidencePolicy.ts` and `.test.ts`
- `apps/api/src/routes/taxInvoiceEvidence.ts`
- `apps/api/src/app.ts`
- `apps/api/test/p635TaxInvoiceEvidenceRouteBoundary.test.ts`
- `apps/web/src/components/TaxPricingWorkspace.tsx` and `apps/web/src/actionPermissions.ts`
- `tests/frontend/p635-tax-invoice-evidence.spec.ts`
- `scripts/verify-p635-tax-regulatory.mjs`
- P635 status, implementation, test plan, reports and root gap/roadmap updates.

## Controls
- Organisation-scoped invoice numbering and source transaction uniqueness.
- Only completed retail sales and paid bar tickets are eligible.
- Every source line must have a tax snapshot; the supplied unique snapshot IDs must exactly cover the line count.
- Snapshot rows must belong to the same organisation and outlet.
- Evidence is append-only and content-hashed. Snapshot links are separately stored in a child table with foreign keys to the original immutable tax snapshots; link rows are also append-only.
- The UI and API explicitly state that evidence registration is not legal certification.

## Not delivered / still open
- Jurisdiction-certified statutory invoice templates and e-invoice/authority integrations.
- Jurisdiction-specific tax/excise rules approval and production rate packs.
- Regulatory export generation/submission/acknowledgement lifecycle beyond metadata.
- Licence evidence document authenticity, authority verification and live expiry monitoring acceptance.
- Full refund/credit-note statutory workflow and tax/GL reconciliation acceptance.
- Runtime PostgreSQL, Playwright, provider and legal/accountant acceptance.

## Verification results
- P635 static verifier: 12/12 passed.
- Historical P600–P634 verifiers: 38 passed.
- TypeScript syntax transpilation: 343 files, 0 syntax diagnostics.
- SQL migration static scan: 297 ordered migrations passed.
- P585 release-gate policy checks: 2/2 passed; this does not mean the production gates have run.
- Vitest, semantic typecheck, web build and browser runtime were blocked by missing dependencies/tooling; PostgreSQL runtime and legal acceptance were not run.

## Release status
Source delivered; not runtime accepted or production approved. P585 13 production gates remain NOT_RUN.
