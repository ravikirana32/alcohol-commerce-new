# Alcohol Commerce Platform — Complete Product Delivery Programme

**Original programme baseline:** P513–P623 cumulative source, `0.623.0-dev`

**Current delivered baseline:** P513–P634 cumulative source, `0.634.0-dev`  
**Programme:** P624–P642  
**Purpose:** Complete every in-scope software feature and prove its end-to-end behaviour before the user's final local/physical acceptance.  
**Product source of truth:** `docs/PRODUCT-SCOPE.md`, current `GAP-REGISTER.md`, `FUTURE-FIX-ROADMAP.md`, `P585-PRODUCTION-RELEASE-GATES.json`, current API/web source, migrations, tests and phase manifests.  
**Delivery rule:** A phase is not complete because code or a screen exists. It is complete only when its acceptance criteria, regression tests, documentation and deliverables are satisfied.

---

## 1. Target outcome

At the end of P642, the product should provide working software journeys for:

1. Platform Super Admin and multi-tenant SaaS administration.
2. Retailer Admin and Retail POS.
3. Bar Admin and Bar POS.
4. Brand Portal.
5. Distributor Portal.
6. Trade Partner App/workspace.
7. Legally gated Consumer Experience, with unavailable capabilities disabled unless explicitly approved.
8. Shared catalogue, pricing, tax, stock, procurement, payments, settlement, finance, reporting, security, offline sync and device management.

The expected outcome is not merely a collection of modules. The modules must work together across the browser, API, database, permissions, audit trail and downstream ledgers.

AI remains disabled behind a feature flag unless a separate explicit decision changes that. Live payment capture, real provider dispatch, consumer discovery and offline alcohol financial posting must remain disabled until their separate technical, business and legal gates are approved.

## 2. Completion measurement

Use two different measures; do not combine them:

### A. Feature implementation completion
Tracks whether every approved requirement has been implemented in the correct application, API, database and workflow.

### B. End-to-end verification completion
Tracks whether the implemented requirement has passed automated browser/API/database tests, including success, denial, failure, retry, concurrency, idempotency and reconciliation cases.

A feature is `COMPLETE` only when both are satisfied. Source presence, a mock test, a static verifier, a migration file or a documentation entry alone does not qualify.

### Required status vocabulary

| Status | Meaning |
|---|---|
| `NOT_STARTED` | No usable implementation |
| `DESIGNED` | Requirement/contract documented only |
| `BACKEND_ONLY` | API/domain/database exists; required UI journey is missing |
| `UI_ONLY` | Screen exists; working API/domain flow is missing |
| `PARTIAL_FLOW` | Some steps work, but the full user journey is incomplete |
| `AUTOMATED_TESTED_MOCKED` | Automated tests pass with mocked dependencies only |
| `DATABASE_TESTED` | Real database tests pass, but full browser/API path is not proven |
| `BROWSER_API_DB_E2E_VERIFIED` | Real browser-to-API-to-database automated journey and negative cases pass |
| `BUSINESS_APPROVED` | Named business owner accepts workflow and calculations |
| `PRODUCTION_APPROVED` | All applicable release gates signed off for a deployment |

The feature matrix must record the requirement ID, application/role, screen, API route, service/domain, table/migration, permission, audit event, tests, evidence path, owner, status and open defects.

## 3. Phase delivery protocol

Every phase P624–P642 must:

1. Start from the latest cumulative ZIP, not an old branch or isolated snapshot.
2. Inspect the existing implementation and documents before coding; reuse working code and avoid duplicate modules.
3. Map every task to one or more product requirement IDs in the master feature matrix.
4. Implement the entire agreed vertical slice: UI, API, domain logic, database changes, permissions, audit events, error/retry handling and tests.
5. Add API tests and browser tests. Use real PostgreSQL for persistence, transaction, constraint, tenant-isolation and concurrency assertions.
6. Include positive, negative, boundary, duplicate/idempotency, unauthorized, cross-tenant, cross-outlet and failure/recovery cases where applicable.
7. Run targeted tests plus the complete available regression suite.
8. Run semantic typecheck, production build, migration checks and dependency/security checks when the environment permits. Record exact commands and outputs.
9. Update root `GAP-REGISTER.md`, `FUTURE-FIX-ROADMAP.md`, current assessment, `CURRENT-PHASE.md`, phase docs and manifests.
10. Generate a phase changes ZIP, cumulative ZIP, SHA-256 files and delivery report.
11. Carry all unresolved items forward. Never mark a gap closed just because its implementation was attempted.
12. Keep destructive/external actions disabled in test environments unless an explicit sandbox and safe fixture are configured.

### Definition of Done for each feature

- Correct role can find and use the feature.
- The screen has complete loading, empty, success, validation, permission-denied, server-error and retry states.
- API validates input and derives tenant/outlet scope from authenticated context.
- Database constraints and transactions protect invariants.
- Mutations are idempotent where retries can occur.
- Audit trail captures actor, tenant, outlet, action, entity, before/after or immutable evidence as appropriate.
- Financial and stock side effects reconcile to their source ledgers.
- Browser tests exercise the actual UI against the API and disposable PostgreSQL.
- API tests cover role, tenant, outlet, validation and concurrency boundaries.
- Existing regressions remain green.
- Documentation, traceability matrix and release notes match the actual code.

---

# 4. Complete phase plan

## Wave 0 — Establish the authoritative completion baseline

### P624 — Product requirements traceability and gap reconciliation

**Objective:** Convert the existing product scope, P513–P623 code, phase documents and all open gap registers into one authoritative feature inventory.

**Work**
- Inventory every requirement in `docs/PRODUCT-SCOPE.md`, the cumulative gap register, phase manifests, route files, web navigation/workspaces, migrations and tests.
- Create `docs/MASTER-FEATURE-TRACEABILITY-MATRIX.md` with unique IDs and the status vocabulary above.
- Map each feature to frontend, API, service, database, permission, audit, test and evidence.
- Identify duplicate screens, placeholder screens, dead routes, unused APIs, stale flags, missing navigation and unreferenced components.
- Reconcile root assessment and roadmap version/baseline references to P623.
- Make root `GAP-REGISTER.md` and `FUTURE-FIX-ROADMAP.md` link to the master matrix.
- Separate software gaps from physical/operator/legal/provider acceptance.
- Identify all features explicitly deferred or legally gated; do not silently drop them.

**Acceptance**
- Every product-scope requirement has a unique matrix row.
- Every menu/navigation item is classified as implemented, partial, planned or disabled.
- Every backend route family has an owning feature and test coverage status.
- Every open gap has a priority, dependency, target phase and evidence needed to close it.
- No undocumented assumption is treated as a product requirement.
- Assessment percentage is recalculated from the matrix using disclosed weighting.

### P625 — Automated engineering and E2E foundation

**Objective:** Establish a repeatable automated verification harness before broad feature completion.

**Work**
- Reproducible dependency install, lockfile verification, semantic TypeScript check and production builds for API and web.
- Disposable PostgreSQL test database lifecycle: clean create, migrations, seed, test, teardown.
- API integration harness with real authentication middleware and real PostgreSQL.
- Browser E2E harness with web + API + PostgreSQL; remove mock-only reliance for critical paths.
- Test fixture factories for organisations, outlets, users, roles, products, tax, suppliers, stock, payments and accounting.
- Tenant/outlet isolation test helpers and cross-tenant negative fixtures.
- Stable test data reset, deterministic clock and test-only external provider adapters.
- CI scripts and machine-readable test evidence.
- Quarantine flaky tests rather than hiding failures.

**Acceptance**
- Clean install and builds succeed in a reproducible environment.
- All migrations apply from an empty database and from the supported prior baseline.
- At least one authenticated browser/API/database vertical slice passes.
- CI produces test reports, coverage and build artifacts.
- No production secrets or live payment credentials are used by tests.

## Wave 1 — Platform, identity and outlet foundation

### P626 — Identity, organisation, outlet and RBAC completion

**Work**
- Complete tenant onboarding, organisation profile, outlet hierarchy and operating profiles: retail-only, bar-only and hybrid.
- Complete user invitation, activation, deactivation, password reset/session revocation and membership lifecycle.
- Complete role/permission matrix with least privilege, custom roles where in scope, outlet-scoped access and delegated administration.
- Ensure every read/write path, join, background job and export is tenant/outlet scoped.
- Add audit events for access and sensitive administration.
- Test IDOR, foreign child IDs, role escalation and outlet boundary attacks.

**Acceptance**
- Full role × action × tenant × outlet matrix passes against PostgreSQL.
- A user cannot read or mutate another tenant's or unauthorised outlet's data through UI, API, export, nested IDs or background jobs.
- Deactivated users and revoked sessions lose access.
- Role-gated navigation matches server-side authorization.

### P627 — Platform Super Admin and SaaS tenant lifecycle

**Work**
- Super Admin workspace for tenant search, status, provisioning, suspension, reactivation and support visibility.
- Tenant onboarding wizard and safe initial setup.
- Plan/feature entitlements, subscription lifecycle foundations, usage/limits, trial/renewal/suspension state.
- White-label branding, tenant-specific configuration and domain/theme settings where supported by deployment architecture.
- Platform audit log, support access with explicit approval and time-bound access.
- Operational health and tenant-level diagnostics without exposing tenant secrets.
- Billing integration remains sandbox/manual until separately approved.

**Acceptance**
- A Super Admin can create and configure a tenant, create its first outlet/admin and set entitlements.
- Tenant suspension blocks access safely without deleting tenant data.
- Entitlement limits are enforced in UI and API.
- Tenant data and configuration remain isolated.
- Every privileged support/admin action is audited.

## Wave 2 — Retail and bar point of sale

### P628 — Retail Admin and Retail POS completion

**Work**
- Complete retail product browse/search/barcode/manual lookup, cart, quantity, discounts, customer attachment and checkout.
- Tax/price calculation, rounding, invoice/receipt generation and configurable invoice templates.
- Tender split, cash/UPI/card/manual tender and payment status lifecycle.
- Stock reservation/decrement, sales ledger, tax snapshot, payment ledger and source posting in one controlled transaction.
- Returns, partial/full refunds, voids, exchanges and manager approvals.
- Sales history, reprint, cashier shift, cash drawer, end-of-shift reconciliation.
- Role-based limits and reason capture for discounts/refunds/voids.

**Acceptance**
- Browser sale journey creates exactly one sale, receipt, stock movement, tax snapshot, tender and required accounting source evidence.
- Failed payment or validation leaves no partial sale or stock mutation.
- Duplicate submit/retry does not duplicate sales or tenders.
- Refund reverses the correct quantities, tax, tender and accounting evidence.
- Cashier cannot use manager-only actions.
- Daily sales and shift totals reconcile to source transactions.

### P629 — Bar Admin and Bar POS completion

**Work**
- Complete floor/table map, table status, open/close sessions, transfer, merge and split tables.
- Bar menu, measures/pegs, bottle and open-bottle inventory, modifiers, combos and substitutions.
- Tabs, rounds, KOT creation/update/cancel/re-fire and kitchen/bar preparation state.
- Split bills, partial settlements, multiple tenders, discounts, service charges and tax.
- Void, wastage, complimentary items, manager approvals and reason/audit trail.
- Receipt/invoice templates, reprint and bar shift close.
- Concurrency controls for two operators serving the same table or open bottle.

**Acceptance**
- Complete browser journey from table open → order → KOT → serve → split/settle → receipt → stock/open-bottle depletion → shift close passes.
- Concurrent peg sales cannot oversell remaining volume.
- Duplicate KOT/order/payment requests are idempotent.
- Void/refund/wastage restores or consumes stock and accounting according to approved rules.
- Table transfer/split/merge preserves order and payment ownership.
- All actions are tenant/outlet/role scoped and audited.

## Wave 3 — Catalogue, inventory and procurement

### P630 — Shared catalogue, recipes, pricing and promotions

**Work**
- Complete product/category/brand/variant lifecycle, images, barcodes, SKU, units and tax classifications.
- Retail/bar catalogue separation and shared product identity rules.
- Outlet-specific price lists, effective dates, approval/version history and price change audit.
- Peg measures and bottle-size configuration.
- Recipe/BOM, modifiers, combos, substitution and ingredient consumption.
- Discount/promotion rules, eligibility, stacking, limits and approval.
- Bulk import/export with row-level validation and error reports.

**Acceptance**
- Catalogue changes propagate to correct outlets and channels without changing historical sale snapshots.
- Invalid or unauthorised price/tax changes are rejected.
- Retail and bar prices/measures follow outlet configuration.
- Recipe consumption and substitutions reconcile to inventory.
- Import/export round trips preserve supported data and report invalid rows.

### P631 — Inventory, stock ledger and valuation completion

**Work**
- Immutable stock movement ledger for purchase, sale, transfer, return, wastage, count, adjustment and opening stock.
- Sealed bottle and open-bottle ml balance, peg depletion and conversion precision.
- Batch/lot/expiry, FEFO, quarantine, recall and traceability.
- Multi-outlet transfers with dispatch, in-transit and receipt states.
- Stock counts, variance approval, reason evidence and reconciliation.
- FIFO cost layers, transfer cost carry-over, opening valuation, refund/restock valuation, landed cost allocation and open-bottle costing.
- COGS generation and inventory control-account reconciliation.
- Concurrency and idempotency protection for all stock mutations.

**Acceptance**
- Every stock change has a source event and immutable movement.
- Stock balance equals ledger-derived balance for each tenant/outlet/product/batch.
- Transfer cost and quantity reconcile from source to destination.
- Sale/refund/void/wastage/stocktake produce correct quantities and valuation.
- Open-bottle ml cannot become negative or exceed configured bottle capacity.
- COGS agrees with approved costing method and journals.

### P632 — Procurement, suppliers, GRN and accounts payable

**Work**
- Supplier lifecycle, contacts, terms, tax details, credit limits and documents.
- Purchase requisition, PO, approval, send/acknowledge, partial delivery and cancellation.
- GRN with accepted/rejected/short/over quantities, batch/expiry and evidence.
- Three-way match: PO ↔ GRN ↔ supplier invoice.
- Supplier returns, debit/credit notes, invoice dispute and correction workflows.
- AP invoice, partial payment, allocation, advances, withholding/TDS where applicable, due dates and ageing. P632 implements internal payment drafts/approval/posting, invoice allocations, later advance application and AP ageing; credit/debit notes, TDS, landed cost and AP-to-GL remain open.
- Landed costs, freight and multi-currency where product scope requires.
- Supplier statement and AP-to-GL reconciliation.

**Acceptance**
- Full PO → partial GRN → invoice → partial payment → remaining payment journey passes.
- Over/short/damaged receipts create controlled discrepancies and never silently overstate stock/AP.
- Supplier return and credit note correctly reverse stock and AP.
- Duplicate invoice/provider references are rejected or safely reconciled.
- AP subledger balances reconcile to GL control accounts. P632 posting is subledger-only and cannot be counted as GL reconciliation until P634 evidence passes.

## Wave 4 — Payments and financial correctness

### P633 — Payment orchestration, settlement, refunds and chargebacks

**Work**
- Provider-neutral payment intent/attempt/capture/refund/void status model.
- Sandbox adapters for approved providers (including the existing Razorpay foundation); no live dispatch by default.
- Webhook signature verification, replay protection, idempotency, event inbox, retries and dead-letter handling.
- Partial capture/refund, split tender, failed/abandoned payment and timeout recovery.
- Settlement batches, provider fees, reserves, net/gross matching and bank reference.
- Chargeback/dispute lifecycle, evidence, outcomes and accounting events.
- Cash/UPI/card/manual tender reconciliation and bank statement import/parser.
- Provider configuration, secret handling and tenant isolation.

**Acceptance**
- Simulated provider lifecycle passes from intent through capture, webhook, settlement and refund.
- Duplicate/out-of-order webhooks do not duplicate state transitions or journals.
- Provider gross, fee, net and bank settlement reconcile.
- Refund/chargeback is linked to original transaction, tender and tax snapshot.
- No live external payment action is possible in test or default configuration.

### P634 — General ledger and financial statements completion

**Work**
- Approved chart of accounts and versioned mappings.
- Complete source-to-journal coverage for retail/bar sales, discounts, tax, tenders, refunds, voids, COGS, purchases, AP, settlements, fees, chargebacks, stock adjustments and cash movements.
- Balanced journal creation, immutable posted history, reversal chains and controlled corrections.
- Subledger-to-control-account reconciliations for cash, bank, payment clearing, inventory, tax and supplier payable.
- Trial balance, P&L, balance sheet, cash-flow statement, retained earnings and comparative periods.
- Multi-outlet consolidation and elimination rules.
- Finance exception queue, maker-checker approval and evidence-backed remediation.
- Period close, reopen/reclose governance, snapshots and audit exports.

**Acceptance**
- Every eligible source event maps to the correct balanced journal exactly once.
- Source-to-journal control report has no unexplained missing, duplicate, orphan or amount-mismatch items in seeded scenarios.
- Subledgers reconcile to control accounts.
- Refunds, reversals and corrections preserve original history and correct balances.
- Financial statements agree to trial balance and approved mapping.
- Period close cannot pass with configured mandatory blockers.

### P635 — Tax, excise, licensing and statutory workflows

**Work**
- Jurisdiction/effective-date tax packs, components, place of supply, rounding and inclusive/exclusive prices.
- Retail/bar tax calculation and immutable tax snapshots.
- Refund, void, discount, procurement/input-tax and credit-note tax treatment.
- Licence evidence, outlet capability gating, dry days, restricted products/hours and approval workflow.
- Excise duty/fee rules and configurable reporting.
- Invoice numbering, statutory invoice fields and correction/credit-note formats.
- Batch/lot traceability, FEFO, quarantine, recall and regulatory evidence exports.
- Jurisdiction-specific tests and versioned configuration.

**Acceptance**
- Approved test fixtures calculate tax correctly across retail/bar, discounts, split tenders, refund and void scenarios.
- Licence or dry-day restrictions block prohibited actions server-side.
- Historical transactions retain original rule/tax snapshots.
- Statutory report data ties to source transactions and finance ledgers.
- Legal sign-off remains a separate production gate; software tests do not declare legal compliance.

## Wave 5 — Reporting, partner ecosystem and customer channels

### P636 — Reports, dashboards and scheduled analytics

**Work**
- Role/outlet dashboards for sales, margins, stock, wastage, procurement, staff, shift, tax, finance and partner performance.
- Consistent date/timezone, currency, tax and outlet filter semantics.
- Saved reports, query versioning, parameter validation and reproducible snapshots.
- CSV/XLSX/PDF rendering with access controls and export audit.
- Scheduled report runner with timezone/DST handling, retries, delivery logs and retention.
- Drill-down from KPI to source transactions and ledger evidence.
- Reconcile operational metrics to financial postings.

**Acceptance**
- Report totals match source query and relevant ledger/control totals.
- Role and tenant filters cannot leak data.
- Scheduled reports execute deterministically, handle DST and retry safely.
- Export contents match on-screen filters and snapshot version.
- Failure, timeout and empty-result states are usable and audited.

### P637 — Brand Portal

**Work**
- Dedicated brand-user login, navigation and workspace; do not reuse the Trade Partner workspace as a substitute.
- Brand profile, products, campaign/programme authoring and eligibility.
- Partner/outlet targeting, submission, review, approval and effective dates.
- Benefit/claim ledger, accrual, redemption, settlement and dispute.
- Aggregated privacy-aware performance analytics.
- Budget, cap and duplicate claim controls.
- Role-specific API permissions and audit.

**Acceptance**
- Brand user can create/submit campaign, receive approval/rejection, view eligible partners, inspect claims and reconcile benefits.
- Brand user cannot access retailer/distributor private data outside approved aggregate rules.
- Campaign caps and duplicate claims are enforced transactionally.
- Benefit ledger reconciles to approved settlement.

### P638 — Distributor Portal and Trade Partner App

**Work**
- Dedicated distributor workspace and separate trade partner workspace/role.
- Distributor territories, outlet assignment, catalogue, price/availability, order acceptance and fulfilment.
- Field-sales visit planning, check-in evidence, notes and follow-up.
- Schemes, incentives, claims, approval, benefit ledger and settlement.
- Order tracking, invoice, delivery proof, returns and dispute.
- Partner performance and territory analytics.
- Correct role-specific navigation and APIs.

**P638 implementation status (0.638.0-dev)**
- Delivered: dedicated Distributor Portal UI; profile self-service with verification reset; platform review with immutable evidence; assigned outlet list; distributor-scoped dashboard and supplier order history; platform-only assignment validation/audit; existing order acceptance/processing/dispatch/delivery actions and dispatch evidence.
- Not delivered/accepted: territory hierarchy and field-sales visit workflows; distributor catalogue stock/availability and effective-dated price lists; schemes/incentives/claims/benefit settlement; complete delivery proof, returns/disputes and invoice/settlement integration; authenticated PostgreSQL/browser E2E and business/legal acceptance. These remain in DSR-638-01..13.

**Acceptance**
- Distributor journey from assigned outlet → order → accept → fulfil → delivery proof → invoice/settlement passes.
- Trade partner can perform only assigned territory/outlet actions.
- Visits, schemes and claims have approval and audit lifecycle.
- Distributor/brand/trade/retailer data boundaries are tested.

### P639 — CRM, loyalty and consumer experience

**Work**
- Customer profile, consent, preference and data lifecycle.
- Loyalty earning, redemption, expiry, tiers, points ledger and refund reversal.
- Segments and campaign eligibility with privacy controls.
- Consumer catalogue/discovery only behind legal approval and feature flags.
- Consumer order/booking/engagement flows only where approved by product and jurisdiction.
- Customer support, consent withdrawal and data export/deletion workflows as applicable.
- Avoid exposing licensed inventory or purchase capabilities where not permitted.

**Acceptance**
- Customer consent and privacy state is enforced by UI and API.
- Loyalty ledger is immutable and reconciles on sale/refund/cancel.
- Consumer functionality is unavailable by default and cannot be enabled by tenant self-configuration without approved release policy.
- Approved consumer journeys pass browser/API/database tests.

## Wave 6 — Offline, mobile and device experience

### P640 — Offline-first retail/bar software and sync

**Work**
- Durable local outbox with monotonic sequence, payload version and idempotency key.
- Explicit supported offline operations and local permission/config snapshot.
- Conflict policy for price, tax, stock, customer, table, payment and licence/dry-day state.
- Sync acknowledgement, retry/backoff, gap detection, gap repair, dead-letter and operator recovery.
- Duplicate/reordered/out-of-order message handling.
- Offline transaction review and controlled posting policy.
- Secure local storage, device binding, key expiry and clock-drift handling.
- Keep offline alcohol financial posting disabled until the separate statutory/business gate is approved; build and test the safe quarantine/review flow meanwhile.

**Acceptance**
- Offline queue survives browser restart and network interruption.
- Reconnect replays in correct order without duplicate financial/stock posting.
- Missing sequence and conflict states are visible and recoverable.
- Expired config/permissions block unsafe actions.
- No quarantined offline transaction is silently posted or cleared.

### P641 — Mobile application and device management

**Work**
- Create the separately scoped Expo/React Native app if retained in approved product scope.
- Role-aware mobile login, outlet selection and permitted retail/bar operational workflows.
- Secure token/device registration, device trust, revoke/reset and session management.
- Mobile sync diagnostics and offline queue visibility.
- Device fleet workspace, health, last-seen, software version, queue backlog, alerts and audit.
- Push notification framework only with approved provider and consent.
- Responsive web remains supported; mobile app must not be treated as a responsive page.

**Acceptance**
- Mobile build and automated tests run on supported simulator/device targets.
- Device registration, revocation and tenant isolation pass.
- Mobile workflows use the same server-side authorization and ledger invariants.
- Device health and queue errors are visible and actionable.
- Physical printer/scanner/KDS certification remains a separate user acceptance activity.

## Wave 7 — Integrated acceptance and release candidate

### P642 — Complete product end-to-end closure and release candidate

**Objective:** Prove that the complete approved product scope works as one integrated application. This is a closure phase, not a substitute for implementing gaps left by earlier phases.

**Work**
- Execute full requirement matrix and ensure no in-scope feature remains `NOT_STARTED`, `BACKEND_ONLY`, `UI_ONLY` or `PARTIAL_FLOW`.
- Run clean install, migration from empty and supported upgrade baseline, seed, semantic typecheck, production build and dependency audit.
- Run all API/unit/integration tests and browser-to-live-PostgreSQL journeys.
- Run role/tenant/outlet security matrix and IDOR tests.
- Run transaction concurrency/idempotency, stock/peg contention, payment webhook replay, refunds, settlement and period-close tests.
- Run end-to-end business scenarios across all modules:
  1. Tenant provisioning and outlet setup.
  2. Catalogue/price/tax setup and approval.
  3. Supplier PO → GRN → invoice → AP payment.
  4. Retail sale → tender → stock → receipt → refund.
  5. Bar table → tab/round/KOT → peg depletion → split settlement → shift close.
  6. Stock transfer → receipt → valuation/COGS.
  7. Provider sandbox payment → webhook → settlement → fee → refund/chargeback.
  8. Tax/period reconciliation → GL statements → exception resolution → period close.
  9. Brand campaign → distributor/trade participation → benefit claim → settlement.
  10. Offline queue → interruption → reconnect → replay/recovery.
  11. Report dashboard → drill-down → export → scheduled execution.
  12. Super Admin tenant lifecycle → entitlements → suspension/reactivation.
- Run accessibility, performance/load, dependency/container, secret and security scans.
- Run backup/restore and rollback rehearsals where infrastructure is available.
- Produce consolidated test evidence, unresolved gap report and release candidate manifest.

**Acceptance**
- Every in-scope requirement has a passing evidence link at the required evidence level.
- All critical and high severity defects are closed; lower severity items have explicit owner/decision and do not break required workflows.
- No unexplained accounting, stock, tax, settlement or tenant-isolation discrepancy remains in seeded scenarios.
- Production builds and migrations succeed.
- All required automated suites pass in CI.
- P585 release gates are updated honestly; legal, provider, hardware, pilot and operational approvals remain marked pending until actually signed.
- Deliver one cumulative release-candidate ZIP and checksum, plus complete test report and local runbook.

---

# 5. Cross-phase dependency order

```text
P624 Traceability baseline
  -> P625 E2E/CI foundation
    -> P626 Identity/RBAC
      -> P627 SaaS/Super Admin
      -> P628 Retail POS
      -> P629 Bar POS
        -> P630 Catalogue/Pricing
        -> P631 Inventory/Valuation
          -> P632 Procurement/AP
          -> P633 Payments/Settlement
            -> P634 GL/Statements
              -> P635 Tax/Regulatory
                -> P636 Reporting
                -> P637 Brand Portal
                -> P638 Distributor/Trade
                -> P639 CRM/Consumer
                -> P640 Offline
                -> P641 Mobile/Devices
                  -> P642 Integrated release candidate
```

Some work can proceed in parallel after its dependencies are stable, but every phase must integrate against the same current cumulative baseline. Do not start dependent feature work against a stale API or schema contract.

## 6. What “end-to-end working” means

Examples of the expected final acceptance journeys:

| Journey | Must prove |
|---|---|
| Retail sale | UI → auth → price/tax validation → sale transaction → tender → stock ledger → tax snapshot → journal/source posting → receipt/history |
| Bar order | table/session → tab/round → KOT → serve → bottle/peg depletion → split tender → receipt → shift reconciliation |
| Procurement | supplier → PO → approval → GRN → stock/batch/cost → invoice match → AP → payment → GL |
| Refund | original sale lookup → permission/approval → tender refund state → stock policy → tax reversal → accounting reversal → audit |
| Settlement | provider event → signature/replay checks → batch → gross/fee/net → bank match → clearing journal → exception workflow |
| Period close | source completeness → subledger reconciliation → GL trial balance → exceptions/waivers → approved close snapshot |
| Partner programme | brand campaign → eligibility → distributor/trade participation → claim → benefit ledger → settlement |
| Offline sync | durable local event → reconnect → ordered/idempotent API sync → server validation → posting or quarantine → recovery evidence |
| Reporting | role-scoped dashboard → drill-down → reproducible snapshot → export/schedule → delivery evidence |
| SaaS onboarding | Super Admin tenant create → outlet/admin → plan/entitlement → tenant login → isolation and suspension lifecycle |

## 7. Physical/local testing boundary

The user will perform physical/local acceptance after the software programme. The phases should therefore automate everything that can be tested in software before asking for physical confirmation.

**Automate before user testing:**
- API and database behaviour.
- Browser UI workflows.
- Role/tenant/outlet access.
- Business calculations and ledger invariants.
- Retry, idempotency, concurrency and recovery.
- Offline queue logic using network simulation.
- Payment lifecycle using provider sandbox adapters.
- Report rendering and scheduled execution.
- Build, migration, security and regression checks.

**Leave for the user's later local/physical acceptance:**
- Actual receipt printer, barcode scanner, cash drawer, KDS and other hardware compatibility.
- Real network outage/reconnect behaviour on the target site/network.
- Physical stock count and bottle/peg calibration.
- Real provider account certification and live payment activation.
- Outlet operator usability/training and pilot acceptance.
- Jurisdiction/legal/tax/excise approval by qualified owners.

The fact that these remain for later acceptance must not be used as an excuse to skip automated software testing.

## 8. Safety and scope constraints

- No live payment capture, refund dispatch, provider outbound call or bank write operation during automated tests.
- Provider tests use sandbox/fake adapters and isolated credentials.
- Offline financial alcohol posting stays disabled unless explicitly approved after applicable statutory and business review.
- Consumer discovery/order capabilities remain disabled until approved for the target jurisdiction and operating profile.
- Tenant and outlet permissions are enforced server-side; frontend hiding is not security.
- Posted financial and stock ledgers remain immutable; corrections use controlled reversal/adjustment evidence.
- No automatic clearing of finance exceptions or automatic period close.
- AI remains disabled by default.
- Never claim legal compliance from a code test.

## 9. Progress reporting and percentage calculation

At P624, publish the weighted master matrix and baseline percentage. Thereafter recalculate at each phase.

Suggested weighting:
- Core retail/bar transactions: 25%
- Catalogue/inventory/procurement: 15%
- Payments/finance/tax: 20%
- Platform/SaaS/security: 12%
- Partner/CRM/consumer/mobile: 13%
- Reporting/offline/device: 10%
- Automated integration/release evidence: 5%

Within each requirement, award:
- 0%: not started/designed only
- 25%: backend or UI only
- 50%: partial integrated flow
- 70%: mocked automated test passed
- 85%: real database/API integration passed
- 100%: browser/API/database E2E and negative/recovery cases passed

Business/legal/production approvals are reported separately, not hidden inside the software percentage.

## 10. Required deliverables at the end of every phase

- Cumulative source ZIP.
- Phase-only changes ZIP.
- SHA-256 checksums for both.
- Phase implementation document.
- Phase test plan and executed test report.
- Phase status and delivery report.
- Updated master feature matrix.
- Updated root gap register and future-fix roadmap.
- Updated current phase/version/manifest.
- Known issues and exact commands to reproduce tests.
- No claimed success for checks that were not run.

## 11. Final completion promise and limitation

The engineering target is to make all approved in-scope software features pass the stated end-to-end acceptance criteria by P642. If a phase reveals a defect or a feature is not actually complete, it must be fixed in that phase or carried into a dedicated corrective phase before P642 closure. The phase number is not a reason to waive acceptance.

No one can honestly guarantee zero defects in all environments. The deliverable at P642 must therefore be a verified release candidate with explicit evidence, known limitations and a truthful gate report—not a claim that physical, legal, provider or production acceptance has already happened.

**Final handoff:** after P642, provide the cumulative ZIP, checksum, local installation/run instructions, seeded test accounts/fixtures (non-production only), automated test commands, full feature matrix, E2E evidence report, unresolved issues and the physical acceptance checklist for the user's local testing.

---

## 12. Immediate next action

Start **P624** from the P623 cumulative archive. Do not begin P625 or a feature implementation phase until the master matrix has reconciled the full product scope and the source-level gaps. Then proceed phase-by-phase through P642, preserving the latest cumulative baseline and all working features.
