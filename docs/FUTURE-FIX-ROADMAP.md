# Future Fix Roadmap — Alcohol Commerce Platform

**Current baseline:** P513–P638 cumulative v0.638.0-dev  
**Authoritative feature inventory:** `docs/MASTER-FEATURE-TRACEABILITY-MATRIX.md` (55 requirement rows)

This roadmap is the execution queue, not a declaration that work is complete. The master feature matrix is the authoritative requirement-level inventory; root `GAP-REGISTER.md` remains the detailed cumulative gap history. Items stay open until code, automated runtime evidence and applicable business-owner acceptance are recorded.

## P624–P642 complete product delivery programme

- **P624:** Product requirements traceability and gap reconciliation — delivered.
- **P625:** Reproducible build, disposable PostgreSQL, authenticated API and browser E2E harness.
- **P626:** Identity, organisation, outlet and RBAC completion.
- **P627:** Platform Super Admin, SaaS tenant lifecycle and entitlements.
- **P628:** Retail Admin and Retail POS completion.
- **P629:** Bar Admin and Bar POS completion.
- **P630:** Shared catalogue, recipes, pricing and promotions.
- **P631:** Inventory ledger, batch/FEFO, open-bottle costing, FIFO valuation and COGS.
- **P632:** Supplier, procurement, GRN and accounts payable.
- **P633:** Payment orchestration, webhooks, settlement, refunds and chargebacks.
- **P634:** General ledger, subledgers, statements and period close.
- **P635:** Tax, excise, licensing and statutory software workflows — invoice evidence register delivered; jurisdictional exports, credit-note flows and legal acceptance remain open.
- **P636:** Dashboards, report governance, renderers and scheduling.
- **P637:** Dedicated Brand Portal.
- **P638:** Dedicated Distributor Portal foundation delivered (profile/verification, assigned outlets, supplier order dashboard and fulfilment evidence); territory hierarchy, complete Trade Partner App, catalogue availability, returns/claims and delivery/settlement remain open.
- **P639:** CRM, loyalty and legally gated Consumer Experience.
- **P640:** Offline outbox, sync, conflict, recovery and safe quarantine workflows.
- **P641:** Native mobile application and device management.
- **P642:** Integrated product E2E closure and release-candidate evidence.

**Programme rule:** A phase number never waives acceptance. Any incomplete requirement is carried into a corrective phase; no feature is marked complete without the required browser/API/database evidence.


This roadmap is a prioritised execution queue, not a declaration that work is complete. Items stay open until code, runtime evidence and the relevant business owner acceptance are recorded. The root `GAP-REGISTER.md` is the full cumulative inventory; this file groups the next fixes into delivery waves.

## Priority 0 — Finance correctness and close integrity

1. **P602 — Source-to-journal completeness and reconciliation**
   - Build a tenant/outlet/date-scoped control report comparing eligible source events (sales, refunds, settlements, COGS, purchases) with `p536_source_postings` and linked journals.
   - Distinguish not eligible, missing posting, rejected, duplicate, orphan journal and amount mismatch.
   - Do not auto-post missing items. Provide a controlled remediation queue and immutable run evidence.
   - Acceptance: seeded fixtures for each source type; no false-positive closure; cross-tenant negatives; finance owner sign-off.
2. **P603 — GL and subledger reconciliation**
   - Reconcile payment clearing, inventory, tax payable, supplier payable and cash/bank control accounts to their source ledgers.
   - Add exact currency/period rules, explainable variance lines and maker-checker write-off controls.
3. **P604 — Refund, chargeback and supplier credit accounting**
   - Add explicitly approved journal mapping for refunds/chargeback outcomes/supplier credit notes, tied to original tax and tender snapshots.
   - Keep provider dispatch separate; no automated external payment action.
4. **P605 — Period close completion**
   - Improve close blockers to cover source posting gaps, reconciliation variances, pending reversal requests, missing cost valuation, tax mapping and unapproved adjustments.
   - Add reopen/reclose governance, close checklist and signed evidence.

## Priority 1 — Accounting and reporting completeness

5. Complete indirect cash-flow statement, retained earnings, chart-of-account mapping approval/versioning, consolidated statements and audit export.
6. Add journal reversal chain/adjustment policy (including correction after an approved reversal) with no mutation of posted history.
7. Add report query versioning, reproducible exports, CSV/XLSX/PDF rendering, timezone/DST scheduler and delivery evidence.
8. Add multi-outlet consolidation and elimination rules; reconcile operational sales metrics to posted accounting revenue.

## Priority 2 — Inventory, procurement and statutory controls

9. Complete FIFO cost layer transfer, opening stock valuation, refund restock valuation, open-bottle/peg volume costing, landed costs and COGS journal integration.
10. Complete supplier credit notes, AP settlement/journals, three-way-match exception approval, multi-currency and delivery proof flows.
11. Complete statutory tax/legal review, effective-dated tax packs, place-of-supply/interstate rules, invoice rounding fixtures and alcohol/excise reporting approvals.
12. Complete wastage/void accounting, batch/lot traceability and physical stocktake acceptance.

## Priority 3 — Provider, bank and device integrations

13. Certify provider sandbox lifecycle (capture/refund/webhook retry/replay/settlement/chargeback) before any production dispatch flag can be enabled.
14. Add bank file parser certification and bank feed controls; no auto-writeoff without approval.
15. Harden outbound provider egress (DNS rebinding, private/reserved IP blocks, redirects, proxy, TLS, credential vault, rotation, signed payloads, retry/DLQ and receipts).
16. Complete POS hardware, printer/KDS, trusted-device, offline sync conflict and secure-time acceptance. Offline alcohol financial posting remains disabled until statutory and operational approval.

## Priority 4 — Security, reliability and release acceptance

17. Run authenticated RBAC matrix and cross-tenant IDOR tests against live PostgreSQL; validate all role/action paths.
18. Complete dependency/container scans, penetration test, secrets/key rotation, audit retention/SIEM, gateway/WAF and load/performance tests.
19. Execute clean install and upgrade migrations, semantic typecheck, production builds, API/Vitest, Playwright and full browser-to-live-PostgreSQL journeys.
20. Execute backup restore/failover drills, monitoring/alert/SLO checks, rollback rehearsal, support/runbook training and named pilot approvals.

## Release safety gates

- Production decision remains **NO-GO** until all mandatory gates in `P585-PRODUCTION-RELEASE-GATES.json` have independent evidence and named approval.
- Live payment capture, outbound provider dispatch and offline alcohol financial posting remain disabled.
- AI functionality remains disabled unless explicitly re-approved in a separate phase.
- Do not mark an item complete based only on static source inspection or a documentation change.

## Update protocol for every phase

At the end of each phase, update this roadmap and root `GAP-REGISTER.md`, record phase status and exact validation commands/results, carry forward all unresolved work, and generate cumulative Markdown/DOCX registers plus a cumulative ZIP and SHA-256 checksum.


## P603 delivery update — General-ledger period reconciliation
- **Delivered in source:** period-scoped GL scan, posted journal balance/line checks, draft journal detection, inactive/non-postable account activity checks, immutable run evidence and tenant-scoped run history.
- **Still open:** true payment-clearing, inventory, tax-payable, supplier-payable and cash/bank subledger-to-control-account reconciliation; maker-checker variance disposition; PostgreSQL/API/UAT acceptance.
- **Do not treat the P603 GL scan as proof that the subledgers reconcile.**

## Next recommended work
1. P604 — true control-account/subledger reconciliation with source-specific totals and explainable variances.
2. P605 — refund, chargeback and supplier-credit accounting mapping and journal coverage.
3. P606 — period-close blockers tied to unreconciled sources, open reversals, valuation and unapproved adjustments.


## P604 delivery update — Provider settlement subledger reconciliation
- **Delivered in source:** period-scoped settlement batch scan, mapping/source-posting/journal existence checks, mapped gross/fee/net line comparisons, immutable run evidence and tenant-scoped history.
- **Still open:** verify batch-to-source-posting ID contract across all provider/import paths; validate mapping semantics with Finance/CA; multi-currency; partial/refund/dispute cases; PostgreSQL/API/UAT acceptance.
- **Not covered yet:** inventory valuation-to-GL, tax payable-to-tax snapshot, supplier payable-to-GRN/AP, cash/bank-to-shift cash and bank statement reconciliation.

## Next recommended work
1. P605 — inventory valuation and stock ledger to inventory control-account reconciliation.
2. P606 — tax payable reconciliation to immutable tax snapshots and posted journals.
3. P607 — supplier payable and goods-receipt reconciliation.
4. P608 — cash and bank control reconciliation to shift counts and statement lines.
5. P609 — maker-checker variance disposition and period-close blocker integration.

## P605 follow-up work
1. Add immutable, dated inventory valuation snapshots so a period-end FIFO subledger can be compared with the GL at the same cutoff.
2. Support effective-dated inventory control-account mappings by outlet/category and validate mapping coverage.
3. Add multi-currency valuation, FX translation, and consolidation controls.
4. Add authenticated PostgreSQL integration tests for missing/ambiguous mappings, quantity mismatch, unvalued units, GL mismatch, tenant isolation, and immutable evidence.
5. Obtain Finance/CA approval for inventory valuation and journal-accounting assumptions; add approved variance disposition without mutating historical evidence.

## P606 follow-up work — Tax payable reconciliation
1. Add refund/void/offline/procurement tax source adapters and signed tax subledger movements so GL liability is compared to all in-scope tax sources.
2. Add dated immutable tax period snapshots and historical as-of reconciliation with accounting period cutoffs.
3. Reconcile tax components and jurisdictions separately (CGST/SGST/IGST/state excise/cess/VAT), including place-of-supply and interstate fixtures after legal/CA review.
4. Support component-specific/effective-dated tax control-account mappings and multiple jurisdictions without collapsing liabilities into one account.
5. Add contract and database acceptance tests for snapshot integrity, discounts, inclusive/exclusive tax, rounding, refund reversals, source-posting idempotency and cross-tenant isolation.
6. Obtain Finance/CA/legal approval of statutory tax packs and reconciliation conventions before production use.

## Next recommended phase
- P607 — supplier payable and goods-receipt/GRN-to-AP control-account reconciliation.


## P607 follow-up gaps
1. Implement supplier payment allocation and AP ageing balances, including PART_PAID invoices.
2. Link supplier returns to supplier credit notes and approved AP reversal journals.
3. Reconcile supplier advances, debit notes, TDS/withholding and payment settlement.
4. Recalculate invoice-to-PO-to-GRN line-level quantities and values in reconciliation evidence.
5. Add multi-currency and landed-cost support.
6. Complete PostgreSQL, API role/tenant, browser and Finance/CA acceptance.


## P608 follow-up gaps
1. Add explicit cash and bank control-account mappings and reconcile posted GL activity to subledger activity.
2. Reconstruct shift cash expected values from tender allocations, refunds and shift cash movements with explicit source-to-shift attribution.
3. Import bank opening/closing balances and reconcile statement balances, not only transaction activity lines.
4. Add bank fee, chargeback, refund and cash deposit/withdrawal journal coverage.
5. Define multi-counter denomination count approval and authoritative count selection.
6. Complete PostgreSQL, API role/tenant, browser and Finance acceptance.


## P609 follow-up gaps
1. Integrate unresolved and pending exception dispositions with period-close blockers using finance-approved severity and waiver policy.
2. Add exception ownership, due dates, ageing, escalation and audit reporting.
3. Add dashboard UI, filtering, export and drill-through to source transactions.
4. Add pagination and indexed server-side exception extraction at scale.
5. Add correction evidence linkage and a re-run workflow that verifies an exception is genuinely cleared.
6. Complete PostgreSQL clean install/upgrade, authenticated role/tenant tests, browser and Finance UAT.


## P610 follow-up gaps
1. Obtain Finance approval for date overlap/as-of date run selection and define mandatory reconciliation phases.
2. Configure severity and waiverability per exception type; consider non-waivable statutory, fraud and materiality blockers.
3. Add dashboard UI for close checklist, waiver requests, independent approvals and evidence drill-through.
4. Add close notifications, ageing, escalation and close calendar.
5. Add period reopen/reclose workflow with dual authorization and immutable event history.
6. Test concurrent close attempts and waiver decisions under PostgreSQL row locks.
7. Complete clean-install/upgrade, tenant isolation, RBAC, browser and Finance UAT.


## P611 follow-up gaps
1. Run production Vite build and authenticated browser tests against a configured PostgreSQL environment.
2. Add API pagination and filters for large waiver queues and evidence history.
3. Improve reviewer identity display and decision audit detail in the UI.
4. Add explicit loading/error retry states and accessible status announcements for every async action.
5. Add exception finding drill-through and links to source reconciliation runs.
6. Complete mobile, keyboard, screen-reader, role and tenant acceptance.

## P612 — Exception evidence follow-through (next acceptance work)
- Execute PostgreSQL migration and tenant/RBAC/API integration tests for exact P603–P608 findings.
- Add browser/mobile/accessibility acceptance for drill-down and append-only evidence.
- Define a controlled re-reconciliation workflow with phase-specific comparison rules; only permit resolution when a new run demonstrably clears the same issue and an independent reviewer accepts the evidence.
- Preserve immutable source runs; do not auto-post journals, adjust inventory/tax, issue refunds or dispatch providers as part of exception handling.

## P613 delivery update — Controlled reconciliation recheck
- **Delivered in source:** newer same-phase run linkage, immutable snapshot fingerprints, independent maker-checker review, one-way review state, append-only event history.
- **Important limitation:** P603–P608 findings do not yet share a formally defined semantic issue identity. `RECHECKED_CLEAR` is a human attestation and not a machine-proven universal resolution. Source findings and finance records remain unchanged.
- **Still open:** live PostgreSQL migration and API tests, tenant/RBAC matrix, semantic comparator design, Finance approval, browser/UAT and production build.

## Next recommended phase — P614
1. Build source-specific reconciliation finding contracts and fixtures for P603–P608; document stable issue keys and matching rules per phase.
2. Add comparator tests for same issue, changed issue, absent issue, duplicate findings and reordered findings; never rely on array index alone for cross-run identity.
3. Add a read-only resolution evidence view joining P612 correction evidence and P613 reviewer attestations.
4. Only after Finance approval, define whether an attestation may satisfy any disposition/period-close control; default remains no automatic bypass.


## P614 delivery update — Conservative reconciliation comparison
- **Delivered in source:** phase-specific identity profiles, read-only comparison endpoint, explicit ambiguity/non-comparable outcomes, newer-run validation, tenant scoping, append-only comparison evidence migration.
- **Limitations:** current identities cover known emitted finding shapes only; `NOT_PRESENT_IN_NEW_RUN` is not resolution. Migration evidence table is prepared but endpoint currently returns comparison output without persisting a comparison row.
- **Next:** P615 should add fixture-backed identity contract coverage and integrate durable comparison evidence only after confirming all phase-specific shapes.

## P615 delivery update — Durable reconciliation comparison evidence
- Persisted comparison snapshots via a Finance-managed endpoint and exposed tenant-scoped evidence history.
- Stored source/recheck findings fingerprints and comparison fingerprint; duplicate stable identities on either side are now ambiguous.
- Migration 288 adds comparison fingerprint and source-run lookup index.
- Static checks pass; PostgreSQL runtime, API integration, production build and Finance UAT remain NOT RUN.

## Next recommended phase — P616
1. Build explicit fixture suites from actual emitted P603–P608 finding payloads.
2. Validate same, changed, missing, reordered, duplicate and non-comparable cases per phase.
3. Define canonical JSON hashing and criteria-version compatibility rules with Finance.
4. Keep resolution and period-close effects disabled until independent Finance approval and runtime acceptance.


## P616 update — 2026-11-15
- Comparator extracted to shared production service and exercised by deterministic P603–P608 fixture tests.
- Remaining: Finance-approved fixture coverage for all real finding variants, criteria-version policy, PostgreSQL/API tenant and permission tests, browser/mobile/accessibility UAT, semantic TypeScript typecheck and production build.


## P617 update — criteria-version-aware reconciliation comparison
- Implemented: P617 comparison wrapper requires equal, non-empty criteria versions; missing/different versions yield NON_COMPARABLE. Preview and persisted comparison routes use the policy.
- No migration required; criteria versions are already included in comparison evidence payloads.
- Remaining: Finance-approved criteria compatibility matrix; real source finding fixtures for P603–P608; PostgreSQL/API/browser runtime tests; semantic TypeScript typecheck; production build; Finance UAT.
- Cross-version compatibility is not inferred. Comparison does not resolve exceptions or mutate financial records.


## P619 — Persisted comparison evidence policy versioning
- Persist the comparator policy version and criteria versions in durable comparison evidence.
- Add replay verification that recomputes evidence fingerprints against immutable source runs.
- Keep cross-version compatibility disabled until Finance approval and signed-off fixture set exist.


## P620 — Reconciliation evidence operational review workspace
- Surface comparison evidence verification status in the Finance UI.
- Provide filters for verified, mismatched, legacy and missing-source evidence.
- Add a review trail for integrity mismatches without changing original evidence.
- Keep all remediation as a separate approved workflow; no automatic finding resolution or ledger posting.


## P620 follow-through — Finance evidence review acceptance
1. Execute authenticated browser tests for each integrity status, including legacy and missing-source cases.
2. Run PostgreSQL-backed tenant isolation and role/permission negative tests for evidence listing and verification.
3. Add Finance owner review of the evidence detail terminology and operational procedure.
4. Keep evidence integrity status separate from exception disposition, waiver approval and period-close authorization.


## P622 follow-through — live acceptance of comparison evidence pagination
1. Run `test:api:p622` with workspace dependencies installed and retain the Vitest report.
2. Add PostgreSQL-backed two-organisation fixtures; prove list and count results never cross organisation boundaries under real authentication and `finance:view` allow/deny roles.
3. Exercise concurrent evidence inserts while paging; document expected offset-pagination movement or move to a cursor strategy if Finance requires snapshot-stable traversal.
4. Add browser E2E for page navigation, refresh, empty states, loading/error states and page-local filters; complete keyboard/screen-reader review.
5. Obtain Finance owner acceptance of page-local filtering and evidence review semantics.
6. Keep integrity status distinct from approval, exception resolution and period-close authorization.

## P623 follow-through — PostgreSQL acceptance execution
1. Provision a disposable loopback PostgreSQL database with migrations 287–289 applied and at least two test organisations.
2. Run `npm run test:api:p623` with `P623_COMPARISON_EVIDENCE_TEST_DATABASE_URL` set; retain the full Vitest output and confirm the database remains unchanged after rollback.
3. Add an authenticated HTTP-to-PostgreSQL test harness using real JWT/session middleware and `finance:view` allow/deny roles; verify tenant isolation through the API, not only SQL predicates.
4. Test concurrent inserts while paging and agree with Finance whether offset pagination is acceptable or cursor/snapshot semantics are required.
5. Complete browser, accessibility, semantic typecheck/build and Finance UAT before release consideration.

## P625 engineering foundation — carry-forward actions
- Execute `npm ci` on a supported networked runner and archive the install/build logs; confirm lockfile reproducibility.
- Run `npm run test:api:p625` and the full API suite; fix any runtime failures rather than weakening assertions.
- Provision an isolated loopback PostgreSQL database with a `_test` suffix, run migrations from an empty database, then execute database suites and upgrade/idempotency checks.
- Extend authenticated HTTP-to-PostgreSQL tests with two organisations, multiple outlets and role matrices; include IDOR, cross-tenant denial, idempotency, concurrency, rollback and recovery.
- Run Playwright API/browser acceptance with PostgreSQL and web services running; publish HTML report, traces and accessibility findings.
- Run semantic typecheck and production build. Verify GitHub Actions workflow on a real CI run.
- Add domain fixture factories as the target feature phases are implemented. Do not mark the master feature matrix E2E complete based on test scaffolding or static checks.

P625 runtime blockers remain open; P626 must carry these forward and close relevant identity/RBAC runtime coverage before feature completion claims.


## P626 follow-through — IAM acceptance and security closure
1. Run P626 middleware tests and the complete API test suite after a clean `npm ci`.
2. Execute authenticated PostgreSQL tests for user/session subject binding, session revocation/expiry, user disablement, platform-admin demotion, membership revocation/role changes and organisation switching.
3. Use two organisations and at least three outlets to prove cross-tenant and cross-outlet access denial across every route that accepts an organisation, outlet, member, invitation or resource identifier.
4. Complete browser journeys for login, multi-organisation selection/switch, invitation acceptance, role changes, outlet access assignment and logout. Include expired/used invitations, last-owner protection, self-demotion, permission denial and stale-session recovery.
5. Add or separately plan password reset, MFA, account recovery and session/device management; do not imply these exist.
6. Review platform-admin null-organisation behavior and document explicit platform-vs-tenant scope on each route.
7. Obtain independent security review; no privilege escalation or tenant isolation sign-off is inferred from static verification.

P626 does not close IAM feature rows. Keep `IAM-001` through `IAM-004` at `PARTIAL_FLOW` until real authenticated browser/API/PostgreSQL evidence and required approvals are recorded.

## P627 follow-through — platform SaaS acceptance
1. Run clean `npm ci`, semantic typecheck, production build and full API test suite.
2. Apply migration 290 to disposable PostgreSQL from empty and from P626; verify rerun/idempotency and preserve migration logs.
3. Test tenant provisioning, status transition graph, lifecycle event audit, plan create/update, subscription assignment and rollback using authenticated HTTP-to-PostgreSQL tests.
4. Prove platform routes deny normal organisation users, stale sessions, revoked sessions, disabled/demoted platform admins and malformed tenant/plan IDs.
5. Execute disposable-PostgreSQL acceptance for P644's supported limits (`outlets`, `members`, `products`, `product_variants`) and portal entitlements (`brand_portal`, `distributor_portal`, `trade_portal`); do not infer runtime quota correctness from source tests.
6. Tenant administrator invitation/acceptance and internal-only support cases are implemented; execute P643 invitation and P644 case/member workflows. Tenant impersonation is intentionally not implemented.
7. Add provider-based recurring billing, tax calculation, payment collection, settlement and dunning only behind provider, finance and legal approval gates; current P644 invoices and external-transfer evidence are manual records only.
8. Complete Playwright browser, responsive and accessibility acceptance and obtain independent SaaS/security owner sign-off.
9. Verify suspension/closure impact on outlet operations, devices, offline queues, integrations and financial reconciliation before release.


## P628 follow-through — Retail POS runtime and operational acceptance
1. Apply migration 291 from empty and P627 databases; verify idempotent rerun, foreign-key restriction and index use.
2. Run authenticated PostgreSQL integration for shift-required checkout, sale/shift binding, checkout-vs-close locking, stock rollback and retry-after-close idempotency.
3. Verify reconciliation totals for linked and legacy sales, cash and non-cash tenders, refunds and movements across multiple sequential shifts.
4. Run Playwright flows for product scan/search, cart quantity edits, split tender, successful/failed checkout, receipt printing, sales detail, partial refund, restock and cashier close.
5. Complete discounts/promotions and manager override policy in P630; retain approval and audit trail.
6. Complete returns/exchanges/voids with tax, inventory, payment and GL reversals in their relevant phases.
7. Complete physical scanner, printer, cash drawer, local-network outage and reconnect tests during user acceptance.
8. Run semantic typecheck, production build, full Vitest, PostgreSQL and browser suites; preserve CI artifacts and owner sign-off.

P628 feature rows remain PARTIAL_FLOW until browser/API/PostgreSQL evidence and applicable business approvals exist.

## P629 follow-through — Bar POS runtime and operational acceptance
1. Run `src/services/barKotLifecycle.test.ts` under Vitest; confirm retry returns the existing state without duplicate audit events.
2. Execute authenticated API/PostgreSQL tests for KOT transitions, disabled outlet access, role denial, foreign tenant IDs and concurrent state requests.
3. Run browser E2E for table open, tab/order creation, station-specific KOT routing, accepted/preparing/ready/served lifecycle, split/partial settlement, receipt and table close.
4. Test table transfer/merge/hold/reopen/close concurrency, pending KOT blockers and unpaid balance blockers.
5. Validate manager-approved void/refund/comp workflows and ensure served liquid remains quarantined; no automatic stock restoration.
6. Complete physical KDS/printer, reprint, network interruption/recovery and outlet operator acceptance.
7. Reconcile bar stock/open-bottle volume, COGS, wastage, tax/excise, tender and GL in P630–P642; do not enable live provider dispatch or legal-gated sales prematurely.

BAR-001 through BAR-003 remain PARTIAL_FLOW until authenticated browser/API/PostgreSQL evidence and applicable operational/legal approvals exist.


## P630 follow-through — catalogue, pricing and promotions

- [ ] Execute migration 292 on clean PostgreSQL and P629 upgrade; verify rerun, checksum, rollback and constraints.
- [ ] Run promotion API DB tests for tenant isolation, outlet/product/category validation, case-insensitive code uniqueness, audit and schedule boundaries.
- [ ] Test future price schedule concurrency and effective-date resolution.
- [ ] Add atomic redemption reservation and integrate retail/bar checkout with idempotency, stock rollback, tax snapshots, refunds and GL only after dedicated acceptance.
- [ ] Add customer eligibility, per-customer limits, promotion stacking/priority and usage budgets.
- [ ] Run browser E2E/accessibility, semantic typecheck, production build and business UAT.
- [ ] Complete recipe cost roll-up and ingredient consumption in P631; jurisdiction tax acceptance in P635.


## P631 follow-through — inventory ledger, batch FEFO, costing and COGS
1. Run migration 293 on clean PostgreSQL and a P630-upgraded database; verify rerun, rollback strategy, index plans and data preservation.
2. Run the P631 Vitest suites and full API suite; prove three-decimal precision, deterministic FEFO, expired-batch exclusion, insufficient-batch rollback and duplicate movement replay.
3. Add authenticated PostgreSQL concurrency tests for two sales competing for the same batch, transfer dispatch/receive, stocktake vs sale, returns/restock and idempotency conflict.
4. Reconcile every stock balance to opening snapshot plus signed movements and batch quantities; identify and resolve legacy drift without rewriting immutable history.
5. Validate FIFO layer depletion, aggregate-cent allocation, cost-event replay identity, partial cost coverage and exception aging.
6. Extend recipe ingredient depletion and open-bottle/peg costing through bar ticket, wastage, comp, refund and breakage flows.
7. Reconcile operational COGS evidence to approved inventory and COGS GL control accounts; the P631 COGS endpoint is evidence only and does not post journals.
8. Run Playwright retail/bar inventory journeys, accessibility, semantic typecheck, production build and Finance/Operations UAT.

INV-001..INV-004 remain PARTIAL_FLOW until authenticated browser/API/PostgreSQL evidence and Finance/Operations approval are recorded.

## P632 carry-forward — Procurement and AP
- Run P632 migration 294 on clean and upgraded PostgreSQL; verify checksum/rerun/rollback and concurrency.
- Execute payment idempotency, maker-checker, tenant-scope, invoice overpayment, partial/full allocation and advance allocation race tests.
- Validate AP ageing with independent fixtures and due-date/payment-term cases.
- Add supplier debit/credit notes and link supplier returns to credit evidence.
- P634 must implement balanced AP/advance/payment/credit/tax/bank GL journals and reversals before any finance completion claim.
- Complete supplier invoice attachment retention, stronger duplicate invoice matching, procurement thresholds and browser end-to-end acceptance.

## P633 carry-forward — Payments, settlement, refunds and chargebacks
- Execute migration 295 on clean/upgraded PostgreSQL and verify immutable idempotency evidence.
- Prove concurrent tender allocations cannot exceed retail/bar source payable totals; verify idempotent retries and changed-payload conflicts.
- Validate settlement header gross/fee/net against all provider transaction items, including rounding and partial/multiple capture cases.
- Complete provider webhook event ordering, retries, dead-letter handling, signature rotation and sandbox certification.
- Keep provider capture/refund/reversal dispatch disabled until explicit certification and activation approval.
- P634 must post balanced payment, provider fee, refund, chargeback and bank-clearing journals with reversals and period-close safeguards.
- Complete authenticated API/PostgreSQL and Playwright browser journeys, semantic typecheck, production build and Finance/Operations UAT.

## P634 carry-forward — General ledger and period close
- Execute migration 296 on clean/upgraded PostgreSQL and test concurrent period creation, journal posting, idempotent replay and period-close approval.
- Complete source-to-GL mappings and posting for retail/bar sales, refunds, provider fees, chargebacks, AP invoices/payments/advances/credits, tax and inventory/COGS; prove balanced idempotent journals and reversals.
- Reconcile each operational subledger (AP, inventory, tax, settlement/payment clearing, cash/bank) to GL control accounts with immutable run evidence.
- Independently reconcile trial balance, P&L, balance sheet and cash/bank statements to fixture-level ledger calculations.
- Complete manual journal UI, approval policy, exports, journal drilldown and browser API DB E2E.
- Prove period-close maker-checker under concurrent journal/reconciliation updates; no self-approval, no stale-evidence approval, no automatic exception closure.
- Complete semantic typecheck, production build, PostgreSQL, Playwright, Finance/Accountant/Tax UAT. Keep P585 gates NOT_RUN until each owner signs off.


## P636 carry-forward items — consolidated remediation after product phases

1. PostgreSQL integration and tenant/outlet isolation tests for all governed report queries and execution evidence.
2. Independently reconcile operational dashboards and financial statements to source ledgers and complete source-to-GL posting.
3. Expand reporting coverage for margins, wastage, staff/shift, procurement, tax, excise, AP, payment clearing and partner performance.
4. Build a production-grade scheduler with timezone/DST correctness, retries, idempotent delivery, permissions, delivery evidence and retention.
5. Add XLSX/PDF, streaming, signed downloads, large-export controls and KPI drill-down.
6. Run browser E2E, PostgreSQL, semantic typecheck, production build, performance tests and business UAT.

**Programme policy:** These gaps are intentionally carried forward. Do not silently remove or downgrade them while implementing P637–P642. After P642, create a consolidated remediation plan from `MASTER-OPEN-GAPS-REGISTER.md`, prioritize blockers and criticals, implement one by one, and close only with test/approval evidence.

## P637 carry-forward items — consolidated remediation after product phases

- Execute migration 298 and authenticated PostgreSQL API tests; verify clean install and upgrade.
- Complete cross-tenant/outlet IDOR and role permission tests for all Brand Portal endpoints.
- Verify campaign outlet eligibility, approval/rejection/activation race handling and legal-reference revocation semantics.
- Add secure binary asset upload, scanning, storage access controls, CDN and retention.
- Complete brand identity/KYC verification, privacy-aware partner analytics and accessibility/mobile acceptance.
- Claims remain evidence-only. Design and approve any benefit settlement as a separate AP/GL-controlled workflow before enabling payout.
- Complete Playwright, semantic typecheck, production build, security scans and Brand/Legal/Finance UAT.

All items are tracked as BRD-637-01..13 in `MASTER-OPEN-GAPS-REGISTER.md`. Preserve them through P638–P642; remediate after P642 unless a dependency blocks a later phase.

## P638 carry-forward items — consolidated remediation after product phases

- Execute migration 299 on clean/upgraded PostgreSQL; test append-only evidence, review races and assignment audit.
- Complete authenticated distributor API, role, tenant/outlet IDOR and suspended-organisation tests.
- Define and implement approved distributor KYC, licence/GSTIN verification, territory hierarchy, delegated sales-rep access and assignment lifecycle.
- Add availability/allocation and effective-dated territory price lists; complete partial fulfilment, backorders, shipment, proof-of-delivery, shortages, disputes and returns.
- Design GRN/inventory receiving and AP/credit/settlement integration as separate controlled flows with Finance-approved GL reconciliation. Do not let dispatch evidence post stock or money.
- Complete Playwright, accessibility/mobile, semantic typecheck/build, security scan and distributor/retailer/Legal/Finance UAT.

All P638 items are DSR-638-01..13 in `MASTER-OPEN-GAPS-REGISTER.md`. Preserve P513–P638 open gaps through P642; remediate in the consolidated programme after P642 unless a dependency blocks a later phase.

## P639 carry-forward items — consolidated remediation after product phases

- Execute migration 300 on clean/upgraded PostgreSQL and run authenticated API/tenant/outlet/role tests.
- Complete consent capture proof, purpose enforcement, preference centre and marketing provider delivery/opt-out controls.
- Design points lot allocation/expiry, tiers, checkout redemption, partial refunds and finance liability reconciliation; connect every supported retail/bar/offline path.
- Implement full customer data export/rectification/erasure/anonymisation with DPO/legal retention and legal-hold controls; privacy request intake alone is not completion.
- Complete segments, campaign orchestration, customer support/SLA and consumer discovery frontend only after jurisdictional approvals.
- Keep consumer ordering, booking, inventory, pricing and alcohol purchase disabled until product, legal and platform release approvals are documented.
- Complete Playwright, PostgreSQL, semantic typecheck/build, security scans and CRM/Finance/Legal/DPO UAT.

All P639 items are CRM-639-01..15 in `MASTER-OPEN-GAPS-REGISTER.md`. Preserve all P513–P639 gaps through P642; remediate in the consolidated programme after P642 unless a dependency blocks a later phase.

## P640 carry-forward remediation

Track OFF-640-01 through OFF-640-13 in `MASTER-OPEN-GAPS-REGISTER.md`. Prioritise PostgreSQL migration execution, authenticated multi-device sync, conflict investigation, IndexedDB crash/restart recovery and device security. Do not enable offline alcohol financial or inventory posting without separate Legal/Finance/Security approval.

## P641 carry-forward remediation

Track DEV-641-01 through DEV-641-13 in `MASTER-OPEN-GAPS-REGISTER.md`. Prioritise migration 302 execution, tenant/outlet IDOR tests, device-native signed command delivery and acknowledgement, secure local key storage, lost-device recovery, remote session invalidation and fleet operational alerting. Keep commands allow-listed and do not equate queueing with execution.

## P642 integrated remediation queue

P642 consolidated 18 end-to-end acceptance scenarios. All remain NOT_RUN until provisioned runtime execution and independent evidence review. Use `reports/P642-INTEGRATED-ACCEPTANCE-MATRIX.json` and `reports/P642-RELEASE-CANDIDATE-EVIDENCE.json`.

Remediation priorities: (1) reproducible semantic build/typecheck and dependency scan; (2) PostgreSQL clean install/upgrade through migration 302; (3) authenticated tenant/outlet/role/IDOR matrix; (4) retail/bar checkout, refunds and shift E2E; (5) inventory/procurement/AP/GL reconciliation; (6) payment provider certification; (7) distributor/brand/CRM/loyalty acceptance; (8) offline/device secure recovery; (9) legal/excise/GST approval; (10) restore/failover/performance/accessibility/support/pilot sign-off.

P585 gates remain 13/13 NOT_RUN. Release candidate remains HOLD; production remains NO-GO. Live payment capture, outbound provider dispatch, offline alcohol financial posting and AI remain disabled.


## P643 demo dataset and role test acceptance

- Run clean migration 303 and the full demo seeder on local Docker/PostgreSQL.
- Verify 13 role logins, correct organisation/outlet grants and page visibility.
- Exercise scoped reset, including a deliberate FK-blocked reset case and unrelated-tenant preservation.
- Execute every role-wise guide in `docs/demo-testing/roles/`; record evidence and defects.
- Extend fixtures for the remaining finance/tax/recipe/privacy/subscription/support workspaces only after validating their real schema and workflow preconditions.
- Preserve all P585 NO-GO gates until signed runtime, legal, finance, security and business acceptance exists.
