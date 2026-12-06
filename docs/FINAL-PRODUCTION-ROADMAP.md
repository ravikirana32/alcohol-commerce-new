**Latest assessed source version:** `0.642.0-dev` (P639 CRM, Loyalty and Consumer Experience).

# Alcohol Commerce Platform: Application Assessment and Production Roadmap

**Assessment date:** 16 November 2026  
**Original assessment baseline:** uploaded P586–P597 source; P598 delivery version `0.598.0-dev` (historical analysis).
**Latest traceability baseline:** P513–P641 cumulative source, `0.642.0-dev`; see `docs/MASTER-FEATURE-TRACEABILITY-MATRIX.md`.  
**Decision:** **Not production-ready (NO-GO).** The application is a broad development-stage foundation with meaningful source-level workflows, but the reviewed evidence does not establish a complete, tested, legally approved, supportable bar/POS product.

> Scope interpretation: “standard bar C POS” is treated here as a standard on-premise bar/pub point-of-sale system, with the additional liquor, excise, and licensing controls required by this product. “Implemented” below means present in source unless explicitly called runtime- or end-to-end-verified. A phase document, migration, manifest, or static verifier is not proof that a feature works for operators.

## 1. Executive summary

The product is intended to support licensed-liquor retail, bars/pubs, or hybrid outlets; it also contains brand, distributor, trade, compliance, inventory, and reporting foundations. Its architecture is substantial: a React/Vite web application, an Express/TypeScript API, PostgreSQL migrations, and Docker Compose development services.

Some important business paths are wired through the UI and API. In particular, bar checkout performs server-side validation, tax/excise checks, payment allocation checks, ticket/KOT creation, and stock or open-bottle volume updates in a database transaction. Table sessions and KOT state transitions, retail checkout, shifts, refunds, inventory operations, catalogue/pricing, and role-based authorization also have source implementations.

That is not yet a production claim. Phase 0 stabilized the local engineering baseline. Phase 1 implementation is complete, with its acceptance checks deferred by user decision until Phases 1–8 are implemented. Phase 2 software gaps are implemented, including menu substitutions, operator-facing PO/GRN authoring, multi-receipt three-way invoice matching, and guarded PostgreSQL coverage. Its remaining acceptance is physical/operator validation; historical adjustments without direction evidence remain explicit reconciliation exceptions until source records are remediated. A production-only dependency audit still finds one high-severity issue in the direct `zod` dependency, whose available fix is a major-version upgrade and needs compatibility work. The current P585 production gate remains **NO-GO**, with mandatory release gates not run. A healthy local Docker stack only shows that this development environment starts; it does not establish a production release.

### Bottom line by use

| Intended use | Assessment |
|---|---|
| Local development/demo | Running in the reviewed Docker environment; health endpoint passed. |
| Supervised prototype/pilot | Possible only after resolving the applicable operational, legal, payment, and workflow gaps and documenting limitations. |
| Live customer bar/pub operations | **Do not deploy yet.** End-to-end business acceptance, legal approval, reliable payment/hardware flows, security review, and production operations gates are not evidenced as complete. |

## 2. How to read this assessment

The repository contains extensive phase records and historical delivery evidence. They are useful for requirements and history, but many describe plans, scaffolds, static checks, or phase-specific delivery—not a complete application acceptance.

This assessment uses the following evidence levels:

1. **Planned/documented** — requirement, design, checklist, or roadmap exists.
2. **Present in source** — route/UI/schema logic exists.
3. **Unit/static checked** — a local test or script checks code or a helper; it may not execute PostgreSQL or a real UI journey.
4. **Runtime verified** — exercised against a running application or database.
5. **End-to-end accepted** — a representative user journey passes browser/API/database assertions, including failure and reconciliation cases.
6. **Production approved** — legal, security, provider, restore, pilot, support, and release gates are signed off for the specific deployment.

Do not treat level 1–3 as level 4–6.

## 3. Product and technical shape

### Product scope found

- Licensed-liquor retail, bar/pub, and hybrid operating profiles.
- Separate retail and bar transactions, packaged stock and open-bottle/peg measures.
- Outlet, organisation, role, and permission concepts.
- Retail and bar checkout, tables and KOT, stock/procurement, shift/settlement, tax/excise, reporting, offline-review, and partner-facing modules.
- Regulatory controls are jurisdiction-sensitive and must be configured and legally reviewed; source presence alone does not establish compliance.

The clearest scope reference is [product scope](PRODUCT-SCOPE.md). Historical phase records and cumulative registers are in the [phase-history archive](archive/phase-history/); manifests remain in [manifests](../manifests/), and generated evidence remains in [reports](../reports/).

### Architecture observed

- **Web:** React/Vite single-page application with role/permission-gated navigation and workspaces.
- **API:** Express/TypeScript routes backed by PostgreSQL; authentication, organisation scoping, and permission checks are applied across business routes.
- **Data:** PostgreSQL schema managed by ordered SQL migrations; Redis is part of the local Compose stack.
- **Local deployment:** Docker Compose starts PostgreSQL, Redis, migrations, API, and web. In the reviewed environment, API readiness returned ready and all five services were healthy.
- **Current Compose safety defaults:** Live payments, notifications, offline financial posting, and consumer discovery are disabled in the local Compose configuration. These defaults are appropriate for a development environment, not evidence that a production deployment has been completed.

## 4. Feature assessment

| Area | What exists in source | Assessment and material gaps |
|---|---|---|
| Authentication and roles | Login/session flow; seeded local role accounts; permission-aware navigation and server-side authorization. | Useful foundation. Needs full authentication/security validation, role/tenant negative tests, account lifecycle, and production identity/secret operations. Demo users/passwords are local-only and must not be used in production. |
| Catalogue and pricing | Product/category/brand, outlet-price, bar measure availability, versioned recipes, modifiers, combos, and substitution controls are present. | Operator acceptance and legal price/tax approval remain open. |
| Retail POS | Retail checkout route and POS workspace; server-side checkout, stock, and tax logic; helper/integrity tests. | A meaningful retail workflow exists in source. No reviewed browser test proves a complete sale, receipt, stock ledger, and closeout journey against a real database. |
| Bar checkout | Bar checkout API and POS submission; server-side price/tax/excise checks, tender-total checks, ticket/payment/KOT writes, and stock/open-bottle consumption in a transaction. | Unpaid table-tab rounds, retry-safe partial/mixed tender settlement, and packaged-stock posting have API/database coverage. Open-bottle tab concurrency and live operator acceptance remain. |
| Tables and KOT | Open/transfer/merge/close and hold/reopen table sessions; per-station KOT routing and transitions; reasoned, audited reprints; separately approved cancellation with a persisted restock/wastage disposition. | Tab lifecycle and station splitting have PostgreSQL coverage. The browser uses a printable preview; physical KDS/printer behavior and device acceptance are not verified. |
| Tabs and bill settlement | Unpaid table tabs with multiple rounds; partial and equal split payments; item-level splitting; persisted packaged-line quantity edits; dual-control discount/comp/refund/void requests. | Core paths have separate browser and PostgreSQL tests, including concurrency and post-preparation wastage. The browser tests mock APIs, so a single live browser-to-PostgreSQL acceptance journey remains. |
| Payments and refunds | Manual tender flows plus an initial Razorpay bar-tab sandbox path with server-side signature and captured-status verification. | The provider path is not yet certified; retail integration, webhook recovery, provider-side refunds/voids, disputes, and real terminal acceptance remain open. |
| Shifts and cash | Shift open/current/preview/close and cash movement/reconciliation routes. | Basic shift/cash controls exist in source. Needs role-approved cash operations, full denomination/count variance flow, cash drawer integration, replay/failure testing, and end-to-end closeout acceptance. |
| Inventory and open bottles | Stock balances, receipts, adjustments, batch FEFO, transfers, stocktakes, recipe depletion, packaged wastage, peg-volume depletion, and multi-outlet reconciliation have operator surfaces and automated coverage. | Physical counts/operator acceptance remain; historical adjustments with unknown direction require source-document remediation. |
| Procurement and receiving | Operator-authored POs, separate approval, batch-evidenced GRNs, invoice matching, and variance decisions are implemented. | Supplier payment execution and finance accounting remain Phase 3; physical/operator acceptance remains. |
| Tax and excise | Tax rule/profile/pricing APIs and checkout quoting; licence-condition, excise-rule, and dry-day workflows. | Local compliance foundation only. Karnataka dry-day listing is specifically scoped in the reviewed source; broader jurisdictional rules, legal validation, rule-pack lifecycle, statutory calculation evidence, and production approval are outstanding. |
| Reports and exports | Sales summaries/trends/top products and CSV export. | Operational analytics, not demonstrated statutory tax/accounting reports. Saved-report scheduling reports `schedulerEnabled:false`; caller-provided report evidence is not proof of a trusted reporting pipeline. |
| Offline operation | Browser IndexedDB diagnostic queue and API sync/review endpoints. | **Not an offline POS:** queue is diagnostic-only; financial events enter review and offline alcohol financial posting is disabled. A tested offline sale, safe replay, and controlled reconciliation workflow are not demonstrated. |
| Devices and peripherals | Browser-print handoff/diagnostic surface; KOT reprint opens a print-only browser preview. | Physical printer protocols, station routing, receipt printing, cash drawer, payment terminal, barcode scanner, and device pairing/health management are not established as production integrations. |
| Brand/distributor/trade | Route and workspace foundations are mounted. | The platform has a broader ecosystem scope, but a complete role-based commercial workflow and third-party acceptance were not demonstrated by the reviewed evidence. |
| Audit/security/tenant controls | Auth middleware, permissions, organisation scope, security-related tests, and audit-oriented routes. | Valuable controls, but no independent penetration test, full authorization matrix against live DB, threat-model sign-off, privacy review, or deployment security approval is evidenced. |
| Operations and deployment | Local Docker, health checks, migration runner/checksums, and startup runbook. | Local Docker works. Production topology, backup/restore drill, monitoring/alerting, SLOs, HA/failover, incident/on-call process, rollback rehearsal, support readiness, and load/capacity sign-off are not proven. |

### “Working end to end” answer

The most complete source-wired business paths are:

- **Retail checkout:** POS workspace → retail API → server-side checkout validation/tax/stock logic.
- **Bar checkout and tabs:** POS workspace → bar checkout API → unpaid rounds/KOT/stock; later settlement, split, hold/reopen, transfer/merge, and packaged-item void have API and/or database coverage.
- **Table/KOT operations:** table-session operations and KOT transitions have PostgreSQL coverage; KOT reprint reason/audit and print-preview behavior have PostgreSQL and browser tests.
- **Basic shifts and inventory operations:** API routes and supporting UI workspaces.

However, the repository does **not** currently have evidence to label these production-grade, end-to-end accepted flows. The eight latest frontend browser journeys mock API responses, while guarded PostgreSQL tests separately exercise settlement, table lifecycle, checkout, inventory/cost, split, void, and audit persistence. A single browser-to-live-database acceptance journey, refund/shift close, PEG-concurrency, hardware, and production acceptance are still absent.

## 5. What a standard bar/pub POS must provide

This is the minimum practical target for a reliable bar POS; liquor-specific controls add to it.

| Capability | Standard operational expectation | Current position |
|---|---|---|
| Menu and service setup | Categories, products, sizes/measures, modifiers, combos, price levels, time-based menus, out-of-stock/availability, tax/service-charge configuration. | Catalogue/pricing foundation exists; full menu and modifier lifecycle not demonstrated. |
| Fast order entry | Search/barcode/quick keys, quantity edits, notes/modifiers, repeat rounds, role-specific screens, reliable keyboard/touch operation. | POS workspaces exist; complete bar-specific speed-of-service usability acceptance is absent. |
| Tables, tabs, and walk-ins | Open tab before payment; transfer/merge tables; add rounds; identify/hold/reopen checks; close later. | Unpaid rounds, settlement, transfer/merge, and hold/reopen have API/database coverage; broader operator/UAT acceptance remains. |
| Bar/kitchen production | Route KOT to stations/printers/KDS; acknowledge/prepare/serve; edit/cancel with audit; reprint safely. | KOT transitions and audited reprint preview exist; station routing, printer/KDS operation, and prepared-order recovery are not production-verified. |
| Bill control | Split by item/person/equal shares; partial/mixed tender; merge/separate; discount/comp/void with approvals and audit trail. | Item-level ticket split and equal/partial tender exist for unpaid tabs; order edits/removals, partial-line void, discount/comp rules, and distinct approval flows remain. |
| Payments | Cash/card/UPI or configured tender; terminal capture/refund/void; tips; receipts; duplicate-safe callbacks and settlement. | Razorpay is selected for India and an initial bar-tab flow is implemented in test mode; retail checkout and provider certification are not demonstrated. |
| Cash and shift control | Open float, cash in/out, safe drops, blind close/count, variance reasons/approval, cashier/shift handoff. | Basic shift/cash routes exist; full cash-control and hardware acceptance remain. |
| Inventory and costing | Recipes/BOM and ingredient depletion; open-bottle volume; waste/spillage/comps; receiving; transfers; stock counts; cost/margin. | Stock and peg depletion foundations exist; recipe costing and complete procurement/receiving/stock-control UX are not demonstrated. |
| Liquor-specific rules | Licence/outlet eligibility, permitted product and measure, sale restrictions, age/ID process where required, dry-day/time rules, excise/tax records. | Rules and licence foundations exist; legal/jurisdiction approval and production runtime verification remain open. |
| Returns and incidents | Refund/void/reopen controls, reason codes, approvals, audit, payment reversal, stock disposition. | Some refund paths exist; full provider-linked and cashier-accepted flow is not demonstrated. |
| Reporting | Sales by outlet/product/tender/hour/cashier; tax and excise totals; voids/discounts; stock/cost/margin; shift and settlement reconciliation. | Basic sales analytics/export exists; statutory/accounting and complete operational reporting are not demonstrated. |
| Reliability | Offline-safe behavior or explicit fail-closed mode; idempotency; recovery after power/network failure; backups and restore. | Idempotency foundations exist; offline sale posting is intentionally disabled and recovery/restore acceptance is open. |
| Security and audit | Least privilege, outlet scoping, approval separation, session control, immutable event history, secure secrets, tested backups. | Foundations exist; independent security and production control evidence is absent. |
| Devices and usability | Receipt/KOT printers, drawer, scanner, payment terminal, device status, accessible fast service UI. | Browser-print/diagnostic foundation only; device certification/pairing is not established. |

## 6. Verified checks and current blockers

### Runtime snapshot

At the time of this assessment, local Docker services (`postgres`, `redis`, `api`, and `web`) were healthy and `/api/health/ready` reported HTTP and database checks as ready. This is a local-development health check, not a production deployment test.

### Phase 0 baseline status

Phase 0 is **complete locally**. It fixes compile/test blockers, makes dependency installation reproducible, adds isolated frontend login coverage, and puts the frontend browser tests into CI. The hosted GitHub Actions run itself has not been observed in this session and should still be confirmed.

### Validation run for this assessment

| Check | Result | Interpretation |
|---|---|---|
| Clean dependency install | `npm ci` completed successfully using the new lockfile. | Reproducible dependency graph is now available to local builds and CI. |
| Syntax and migration preflight | 282 TypeScript files transpiled with 0 diagnostics; 259 migrations discovered. | Four duplicate numeric-prefix groups are explicitly allowlisted and checked for deterministic order. Preflight remains static; PostgreSQL rollback/dependency validation is separate. |
| API tests | 21 files, 102 tests passed. | Includes authorization, checkout rules, migration ordering, offline policy, and helper/invariant tests. These are not a substitute for complete database-backed business E2E. |
| API/web typecheck and builds | Both typechecks and both builds passed. | Web production bundle is generated; current bundle is about 333 kB minified JavaScript before gzip. |
| Isolated frontend browser tests | 2 passed. | Covers invalid login feedback and successful login followed by authenticated workspace rendering with a mocked API. |
| Existing browser smoke/platform suite | 10 passed against the running local Docker API/web services. | Covers application loading, auth-screen validation, metadata, health, error contracts, and security headers—not bar transaction acceptance. |
| Local Docker image builds and readiness | API/web images built with `npm ci`; existing Docker API readiness and all service healthchecks passed. | Development environment only; does not establish production deployment readiness. |
| Production dependency audit | 1 high-severity direct dependency finding: `zod`; automated remediation requires a major version upgrade. | Compatibility review and a tested upgrade are still required before production approval. |
| P585 release gates | NO-GO; mandatory gates are reported as not run in the current release evidence. | Build/typecheck, DB/API/browser E2E, security/legal approval, provider certification, restore drill, pilot, support, and rollback evidence must be completed. |

Passing local checks and health endpoints must not be used to waive the unresolved production gates or business workflow gaps.

## 7. Priority gaps and risks

1. **Production release gates remain NO-GO:** local build/typecheck/tests pass, but security/legal approval, provider certification, restore drill, pilot, support, and rollback evidence are still absent.
2. **Core pub workflow needs operational acceptance:** unpaid rounds, partial settlement, hold/reopen, transfer/merge, equal/item splits, persisted line edits, approvals, and void stock disposition have automated coverage. Combined live browser/API/database UAT and physical KDS/printer acceptance remain open.
3. **Payments are not operationally complete:** the Razorpay bar-tab path is test-mode only. Retail provider capture, automatic webhook recovery, provider refunds, reconciliation, terminal certification, and settlement evidence must still be implemented and tested.
4. **Bar production hardware is not integrated:** a browser KOT print preview is not physical integration; station routing, printers/KDS, receipt printing, cash drawer, and terminal operation remain.
5. **Inventory accuracy/cost needs operational evidence:** recipe depletion, batch/expiry FEFO, physical stocktakes, transfers, PO/GRN authoring, menu substitutions/modifiers/combos, bottle-loss recording, invoice matching, and multi-outlet reconciliation have implementation and automated PostgreSQL coverage. Physical stock counts and outlet/operator acceptance remain; historical adjustment rows with unknown direction stay visible as exceptions and require evidence-based data remediation.
6. **Regulatory coverage is not approved:** liquor rules vary by jurisdiction and licence. Current rule packs/statuses and local scope require competent legal/compliance review before any live sale.
7. **Offline behavior is intentionally constrained:** no offline financial alcohol posting is enabled; product behavior during network loss must be explicit, safe, and accepted.
8. **Production operations are unevidenced:** backup/restore, monitoring, alerts, capacity, failover, incident response, data retention, and rollback are mandatory before customer operations.
9. **Documentation/status drift is material:** use P585 evidence for current release status; older phase indexes and manifests can describe narrow source/static delivery or stale phase snapshots. Keep product status synchronized with tested artifacts.

## 8. Phased plan to production readiness

“100% production-ready” is not a permanent property of software; it should mean all defined release gates pass for a named jurisdiction, customer configuration, and deployment. The sequence below turns the current foundation into a measurable release.

### Phase 0 — Baseline and release engineering

**Goal:** Establish a reproducible, green build and credible test baseline before expanding features.

- Fix API TypeScript errors and web `ImportMeta.env` typings.
- Fix the API test failures and suite fixture path; replace brittle source-text checks where practical with behavior tests.
- Resolve duplicate migration prefixes and update migration-order tests to reflect the actual canonical filenames and ordering.
- Add CI checks for typecheck, unit tests, build, migration preflight, and release-gate validation; make failures block merges.
- Verify clean installation from lockfile and document supported Node/Docker versions.

**Exit criteria:** Clean CI on a fresh checkout; API/web typecheck and build pass; all tests pass; migration preflight has no unexplained ordering warnings; one-command local startup and readiness succeed.



### P598 — Baseline stabilisation and web/API test foundation

**Status: implementation added; runtime acceptance pending.**

- Aligned `VERSION`, root/API/web package versions, lockfile workspace metadata, and generated API/web version constants to `0.598.0-dev`.
- Updated Docker Compose API and migration database configuration to use discrete PostgreSQL `PG*` variables on the private Compose network. This avoids malformed connection URLs when local passwords contain URI-reserved punctuation. `DATABASE_URL` remains supported for non-Compose environments.
- Added a PostgreSQL advisory lock to serialise concurrent migration runners and migration-specific failure diagnostics (filename, PostgreSQL code, detail, hint, constraint/table/column where supplied).
- Added API contract tests for service identity/version, safe feature flags, liveness, request correlation, malformed correlation IDs, unknown routes, invalid JSON, and baseline security headers.
- Added browser tests for expired-session cleanup, cashier navigation restrictions, and platform-admin login/logout.
- Added explicit `test:api`, `test:web`, `test:api:db`, `test:all`, and `verify:p598` commands.
- Updated `docs/CURRENT-PHASE.md` and local Docker/test runbook.

**Not yet proven:** Docker image build/start on the user's Mac, actual P586–P597 SQL execution in that environment, semantic typecheck/build, API test suite execution, Playwright execution, browser-to-live-PostgreSQL acceptance, and all production approvals. The previous user-observed migration exit 1 remains unclassified until its actual migration log is captured; P598 improves diagnostics rather than guessing which SQL statement failed.

### Phase 1 — Bar service and tab lifecycle

**Goal:** Complete the core operator flow from opening a tab to closing a settled check.

- Implement unpaid tabs with durable order rounds before payment.
- Add add/remove/edit item controls and tab reopen/hold behavior with permissions and audit.
- Implement table transfer/merge and split/partial/equal bill workflows; support multiple tenders.
- Complete discount, comp, void, cancellation, refund, tip/service-charge, and manager-approval rules.
- Ensure KOTs route and transition correctly per station; prevent duplicate/reordered tickets.
- Add representative browser journeys that assert UI, API, PostgreSQL rows, inventory, and audit events.

**Exit criteria:** Browser/database tests pass for walk-in sale, table tab with multiple rounds, transfer/merge, split and partial tender, cash/card mix, void/refund approval, KOT reprint/cancel, and recovery from duplicate requests.

**Progress snapshot — in progress; Phase 1 exit criteria are not met**

Implemented in this increment:

- Added forward migration `260_p586_bar_tab_lifecycle.sql` for an idempotency record per tab-payment request, allowing a request to contain multiple tender lines.
- Bar checkout accepts an empty payment list only when the order is attached to an open table session. It creates a `SENT` ticket and KOT; the existing transaction still resolves server-side prices, records audit data, and posts stock when the round is sent.
- Added ticket payment settlement with cent-precision balance checks, partial/full status transitions, outlet-access checks, audit events, and retry-safe idempotency. Table-session summaries expose ticket balances, and close rejects unsettled tickets as well as pending KOTs.
- Added a POS choice to send an unpaid round to a table and a table-service control for partial payments. Repeated payments can use different tenders; API requests can also carry multiple tender lines.
- Added table-service controls for multiple payment tenders and equal splitting of the outstanding amount, distributing leftover cents deterministically. Definitive 4xx responses release the payment draft for correction; uncertain server/network failures retain the exact retry payload and idempotency key.
- Added audited OPEN↔HELD tab transitions with required reasons. Held sessions remain reserved, are included in the service UI but excluded from normal session listings, reject new order rounds, and can still be settled and closed when all KOTs are complete. Repeated same-state requests are idempotent.
- Added browser journeys for two rounds on one table, a retried partial UPI payment, mixed CASH/CARD balance settlement, equal three-way splitting of ₹10.00, table closure, and audited hold/reopen controls. The browser journeys mock the API.
- Added an opt-in, guarded PostgreSQL API integration test (`npm --workspace @acp/api run test:bar-tabs:db`) that only accepts a loopback PostgreSQL URL whose database name contains a `test` segment. It verifies KOT transition audit and close blocking for an unfinished KOT, persisted mixed tenders, payment audit, idempotent retry/no duplicate rows, conflicting-key rejection, overpayment rejection, close blocking for a due tab, hold/reopen audit and state, final settlement, and successful table close from a held state.
- Extended the PostgreSQL acceptance test with transfer/merge coverage: transfer updates the active session and ticket label; merge moves tickets and KOTs to the target, combines covers and billed total, closes the source session, and records the merge audit event.
- Added a second guarded PostgreSQL checkout test that creates two unpaid rounds through the API and verifies the persisted ticket/KOT rows, an identical idempotent replay, no payment rows, stock decrement, exactly-once stock movements, and FIFO cost consumption. The test uses synthetic tax/excise fixtures only; it is not legal or tax-rate approval.
- Added audited, idempotent item-level bill splitting for unpaid tickets after KOT completion. The API moves selected complete ticket lines to a separate unpaid bill, recomputes both bill totals from stored line amounts, rejects full-ticket/unknown-line splits or tickets with financial activity, and preserves the original KOT and stock ledger references. The bar tickets UI exposes selected-line splitting with exact retry payload preservation.
- Added `262_p588_bar_tab_item_splits.sql` to persist split request keys and fingerprints, plus a PostgreSQL test asserting split/replay correctness, source/child line totals, audit evidence, and unchanged session billed total.
- Added `263_p589_bar_ticket_void_controls.sql` and `264_p590_bar_kot_reprint_audit.sql`. KOT reprints require a reason and persist actor/audit evidence; the web UI provides a print-only preview.
- Added `265_p591_bar_tab_line_edits.sql`. Unpaid packaged lines can be increased, decreased, or removed before KOT preparation; stock movements, FIFO cost evidence, KOT quantities, ticket totals, idempotency, and audit records are updated together.
- Added `266_p592_bar_ticket_approval_requests.sql` and `267_p593_bar_kot_stations.sql`. Refunds and voids require approval by a different manager; discounts/comps require manager approval; tips/service charges are recorded only with explicit customer confirmation. Product-to-station routing creates separate KOTs and independently managed station queues, with an outlet default station.
- Added `268_p594_bar_void_wastage_disposition.sql`. If a separately approved unpaid-ticket void happens before any station accepts the KOT, eligible packaged stock is restored with RETURN movements and FIFO return-cost layers. If any KOT has started, stock is not restored; packaged quantities and PEG volume are persisted as WASTAGE disposition lines. Served/already-cancelled tickets, missing stock/cost evidence, and unsafe retries fail closed. The selected policy is conservative for a multi-station ticket: once any station starts, all remaining ticket lines are treated as wastage.
- Database coverage now exercises two-station line routing and filtering, reasoned reprints, item edits, separate-manager approval, before-preparation restock, after-preparation wastage without a stock increase, concurrent packaged stock and open-bottle PEG checkouts, and shift-close cash variance. Mocked browser journeys cover tab workflows, approvals, station setup, and KOT operations.

Latest validation: all 268 migrations applied successfully to a fresh disposable local PostgreSQL database; the guarded PostgreSQL suite passed 3 tests; the API unit suite passed 108 tests with 3 opt-in database tests skipped; all 11 frontend browser tests passed; API/web typechecks and builds passed; migration verification and preflight passed across 268 SQL files; and `git diff --check` passed. The PostgreSQL tests exercise the API directly; browser tests mock API responses and are not a combined browser-to-live-database acceptance journey.

Still required before Phase 1 can exit:

- A combined browser/API/PostgreSQL acceptance journey for the critical operator path, including failure/retry behavior and multi-station preparation recovery.
- Physical KDS/printer integration, device outage/recovery testing, and real hardware acceptance; current KOT printing is a browser print preview only.
- Operator UAT and explicit accounting/legal sign-off for wastage classification, tax/excise configuration, refund handling, and closeout controls.
- A customer-facing real-money payment provider/terminal is Phase 3 work; current tender entries are internal records and do not capture funds.

Phase 1 implementation is complete; its final acceptance checks are explicitly deferred by user decision until Phases 1–8 are implemented. Track those checks in [`docs/PHASE-1-DEFERRED-ACCEPTANCE.md`](./PHASE-1-DEFERRED-ACCEPTANCE.md). This deferral does not constitute production approval.

### Phase 2 — Menu, recipes, and inventory integrity

**Status: software implementation and automated acceptance complete; physical/operator acceptance remains.**

**Goal:** Make every sale explainable against menu configuration and stock/cost movements.

- Complete bar menu/measure/modifier/availability/pricing administration.
- Implement recipe/BOM ingredient depletion and margin/cost tracking where applicable.
- Complete open-bottle measurement, spillage/wastage, breakage, comp, and stocktake workflows.
- Complete supplier, purchase order, goods receipt, invoice match, transfer, batch/expiry, and FEFO workflows.
- Make stock movement ledger, inventory balance, and audit state reconcile transactionally.

**Exit criteria:** Automated end-to-end cases reconcile starting stock + receipts − sales − waste + transfers to closing stock, including repeated measures, fractional/invalid quantities, refunds, and concurrency.

**Progress snapshot — software implementation and automated acceptance complete**

- Added migration `269_p595_menu_recipes_and_batch_fefo.sql` for versioned recipes, outlet/measure availability, batch movement evidence, batch-level stocktake snapshots, and transfer batch lineage; existing untracked balances are preserved as no-expiry legacy lots.
- Added bar menu/recipe APIs and a workspace for availability, recipe versions, ingredient yields, and estimated ingredient cost/margin. Bar checkout now checks availability and depletes active recipe ingredients transactionally; eligible ticket voids restore recipe ingredient stock.
- Added batch FEFO allocation and restoration to retail/bar checkout, manual receipts/adjustments, procurement receipts, transfers, offline retail posting, returns, and stocktake controls. Expired stock cannot be sold; expired lots can be recorded as packaged wastage.
- Added idempotent batch receiving, explicit packaged wastage categories, and editable batch/product counts with approval-based stocktake posting; stocktake approvers must differ from the counter. Added frontend and guarded PostgreSQL cases for menu availability, recipe depletion/void, expired-batch prevention, FEFO, maker-checker stocktakes, wastage replay, and batch-receipt replay.
- Added modifier groups/options with required selection rules, per-unit price changes, ingredient stock/batch/FIFO consumption and pre-preparation void restoration; added combo recipe labeling and POS modifier snapshots.
- Added idempotent/audited open-bottle loss transactions and supplier invoice entry with approved-PO/posted-GRN matching, variance review, maker-checker separation, and no payment posting. Matching now supports partial invoices against multiple posted receipts and checks both receipt and approved-PO quantity/value ceilings. A multi-outlet reconciliation API and operator UI preserve the original single-outlet response shape.
- Added operator-facing PO creation/line entry, separate submit/approval, and GRN posting with partial acceptance, supplier batch evidence, optional expiry, and retry-stable idempotency. Accepted expired stock is rejected before it reaches saleable inventory.
- Added recipe-linked substitution configuration, mandatory POS selection, recipe-ingredient suppression, replacement stock/cost depletion, ticket snapshots, and void restoration; open-bottle peg pours cannot apply recipe substitutions.
- Extended guarded PostgreSQL acceptance coverage for modifier and substitution checkout/void restoration, bottle-loss replay/conflict, multi-receipt invoice match/replay/variance decisions, and multi-outlet reconciliation. Added mocked browser journeys for combo/substitution setup, modifier checkout, PO/GRN authoring, invoice entry, and multi-outlet runs.
- Final validation passed: all 271 ordered migrations applied to a fresh isolated PostgreSQL database; the complete API suite passed 116 tests across 25 files, including both guarded PostgreSQL integration tests; all 18 frontend Playwright tests passed; API/web typechecks and production builds passed; migration verification/preflight, syntax transpilation (292 files), inventory checks (8/8), P574 checks (10/10), and P575–P578 checks (36/36) passed; `git diff --check` passed. Browser tests mock API responses, while the guarded integration tests exercise the API against PostgreSQL; a combined browser-to-live-database journey has not been run.

**Only pending Phase 2 exit criterion:**

- Complete physical/operator acceptance at representative outlets: perform real stock counts and receipt/transfer/wastage workflows; confirm scanners, printers/KDS, terminals, and role-based work instructions on actual devices.

**Known data and business boundaries (not Phase 2 coding gaps):**

- Remediate historical stock adjustments with unknown direction only from source documents. The application deliberately reports these as exceptions rather than inferring an increase/decrease sign.
- Dietary/allergen declarations and customer-specific substitution policies require separate approved business and regulatory rules; recipe substitutions implement inventory replacement only.
- Supplier invoice matching is net-goods evidence and does not post supplier payments; payment execution and related financial controls are Phase 3 scope.

### Phase 3 — Payments, cash, tax, and accounting

**Status: in progress. Initial provider selection: Razorpay for India; implement and validate in test mode before any production credentials or live capture.**

**Goal:** Connect POS business records to real money and finance controls.

- Implemented the first provider-backed bar-tab path: idempotent Razorpay order creation for the ticket balance, Checkout.js UI, server-side signature verification, provider-side payment fetch, and atomic recording of captured tenders as pending settlement reconciliation. Ambiguous order creation and captured-payment mismatches fail closed into review.
- Remaining provider work includes browser/network recovery through automated webhook processing, retail checkout, provider-side refund/void handling, provider certification, and real-terminal acceptance.
- Integrate selected payment providers/terminals in a certified sandbox and production configuration.
- Implement idempotent authorization/capture/void/refund/webhook handling and provider outage recovery.
- Complete cash drawer and tender closeout, tips, variance approval, settlement reconciliation, and refund-to-provider behavior.
- Validate tax/excise calculations against approved fixtures and define auditable rule activation/versioning.
- Deliver accounting exports/reconciliation and reports that reconcile to source transactions; distinguish operational estimates from posted totals.

**Validation to date:** migrations through 272 applied to a fresh isolated PostgreSQL database; the complete API suite passed 121 tests, including the Razorpay payment integration test; all 19 frontend browser tests passed; typechecks, production builds, migration checks, syntax checks, and static inventory/payment-finance checks passed. Razorpay requests were mocked in automated tests; no merchant sandbox account, actual credential, live capture, webhook delivery, or provider certification was exercised.

**Exit criteria:** Provider certification passes; no duplicate capture/refund under retry; daily tender, cash, settlement, tax, and ledger totals reconcile exactly on controlled test data; finance and compliance owners sign off.

### Phase 4 — Regulatory and jurisdiction approval

**Goal:** Make permitted operations explicit for the deployment jurisdiction and outlet licences.

- Select launch jurisdictions and obtain qualified legal/compliance interpretation.
- Validate licence evidence, permitted outlet profile, product/measure restrictions, dry days/hours, taxes/excise, required records, and age/customer checks where applicable.
- Promote rule packs through draft → reviewed → approved → active with version/effective dates and audit.
- Test boundary conditions, time zones, holidays, rule conflicts, expired licences, and fail-closed behavior.

**Exit criteria:** Written jurisdiction-specific approval and evidence-backed acceptance suite; no live sale can bypass missing/expired licence or required regulatory restrictions.

### Phase 5 — Devices and offline/continuity behavior

**Goal:** Make a busy bar usable and safe under real hardware and network conditions.

- Certify receipt/KOT printers or KDS, barcode scanner, cash drawer, payment terminals, and device pairing/health lifecycle.
- Design an explicit network-loss mode. If offline alcohol sales remain disabled, provide clear fail-closed messaging and recovery. If enabled later, implement encrypted durable queue, replay/idempotency, conflict review, audit, and approved posting.
- Test device disconnects, paper-out, duplicate print, power loss, stale sessions, clock skew, and network retry.

**Exit criteria:** Device compatibility matrix and pilot sign-off; controlled fault-injection tests pass; no duplicate charge, stock posting, or financial event after reconnect.

### Phase 6 — Security, privacy, and data governance

**Goal:** Prove that the platform protects users, tenants, financial data, and regulated operations.

- Complete threat model and independent penetration test; fix and retest findings.
- Test tenant/outlet isolation, permission matrix, privilege escalation, session/token lifecycle, rate limiting, CSRF/CORS, input validation, and audit integrity.
- Define encryption, key/secret rotation, PII/payment retention, deletion/export, privacy notice, and incident/breach processes.
- Enforce least privilege for operators and administrators; review dependency/SBOM and container image vulnerabilities.

**Exit criteria:** Security review approved; no unresolved critical/high findings; authorization matrix tests pass for positive and negative cases; key rotation and incident response are rehearsed.

### Phase 7 — Production operations and resilience

**Goal:** Operate, monitor, recover, and roll back safely.

- Design production topology, TLS/domain, network policy, secret manager, database/Redis sizing, backups, restore, HA, and migration/rollback strategy.
- Add structured logs, metrics, tracing, dashboards, alerts, audit retention, SLOs, and runbooks.
- Load/stress/soak test peak concurrent tills, checkout latency, database contention, and reports.
- Test backups and point-in-time restore; test failover and release rollback using realistic data volumes.
- Establish on-call, support escalation, maintenance, data recovery, and customer communication process.

**Exit criteria:** Signed restore and rollback drills; capacity/SLO targets met; alert coverage and incident owners documented; no unresolved operational single point of failure without an accepted mitigation.

### Phase 8 — UAT, pilot, and controlled general availability

**Goal:** Validate the complete product in real service conditions before broad launch.

- Run scripted UAT with bartenders, managers, finance, inventory, and compliance.
- Train users; validate opening/closing, stock count, tab handling, settlement, refunds, printer failure, and support escalation.
- Pilot at a limited number of licensed outlets with production-like configuration and daily reconciliation.
- Review defects, safety/compliance incidents, support load, performance, and data integrity; close all launch blockers.
- Obtain product, engineering, security, operations, finance, and legal release approvals.

**Exit criteria:** Pilot success criteria met for an agreed observation window; no unresolved Severity 1/2 issue; financial/inventory/regulatory reconciliation signed off; all mandatory release gates pass and are tied to the exact release artifact.

## 9. Production release definition

A release can be called production-ready only when all of the following are true for the target deployment:

- [ ] Reproducible clean install, API/web builds, typechecks, unit tests, migrations, and browser/API/database E2E all pass in CI.
- [ ] Required bar workflows—including unpaid tabs, split/partial settlement, KOT, shifts, refunds, and inventory—pass UAT.
- [ ] Payment providers and physical devices are selected, certified, and reconciled.
- [ ] Jurisdictional legal/compliance requirements and outlet licences are reviewed and approved.
- [ ] Security/privacy assessment is complete; critical/high issues are closed; tenant isolation is proven.
- [ ] Backup restore, failover, migration rollback, load, and outage recovery drills pass.
- [ ] Monitoring, alerts, SLOs, on-call/support, incident response, and operator training are ready.
- [ ] Pilot is accepted and all release gates are recorded against the exact release version.

## 10. Evidence references

- Product scope: [`docs/PRODUCT-SCOPE.md`](./PRODUCT-SCOPE.md)
- Current release gate/status: [`P585-CUMULATIVE-MANIFEST.json`](../manifests/P585-CUMULATIVE-MANIFEST.json), [`P585-PRODUCTION-RELEASE-GATES.json`](../reports/P585-PRODUCTION-RELEASE-GATES.json), and [P585 status](archive/phase-history/P585-STATUS.md)
- Cumulative open-gap context: [P513–P585 cumulative gap register](archive/phase-history/P513-P585-Cumulative-Gap-Register.md)
- Bar checkout: [`apps/api/src/routes/barCheckout.ts`](../apps/api/src/routes/barCheckout.ts)
- Retail checkout, stock, shifts, and catalogue routes: [`apps/api/src/routes/operations.ts`](../apps/api/src/routes/operations.ts)
- Authentication and authorization: [`apps/api/src/routes/auth.ts`](../apps/api/src/routes/auth.ts), [`apps/api/src/middleware/authenticate.ts`](../apps/api/src/middleware/authenticate.ts)
- Browser POS and bar workspaces: [`apps/web/src/components/POSWorkspace.tsx`](../apps/web/src/components/POSWorkspace.tsx), [`apps/web/src/components/BarServiceWorkspace.tsx`](../apps/web/src/components/BarServiceWorkspace.tsx)
- Offline constraints: [`apps/api/src/routes/offlineSync.ts`](../apps/api/src/routes/offlineSync.ts), [`apps/web/src/components/OfflineDeviceWorkspace.tsx`](../apps/web/src/components/OfflineDeviceWorkspace.tsx)
- Local runtime instructions: [`RUNBOOK.md`](./RUNBOOK.md)

---

This assessment is an engineering review, not legal, tax, payment-provider, security-certification, or operational approval. Revalidate it whenever source, deployment configuration, jurisdiction, provider, or release evidence changes.


## P599 implementation update (2026-11-15)

P599 adds a Razorpay webhook intake endpoint and durable verified-event inbox. It verifies the HMAC against the exact raw request bytes, requires a provider event ID, records a payload hash, handles exact duplicate delivery idempotently, and rejects event-ID/payload conflicts. Webhook receipt alone does not perform financial posting. PostgreSQL migration 273 and API test definitions are included; database/runtime/provider sandbox acceptance remains pending. The P599 release remains development-only and production NO-GO.


## P600 implementation update (2026-11-15)

P600 hardens bank settlement reconciliation and chargeback case governance. Bank matching now uses exact cents and currency, requires the provider settlement batch to be fully matched, records each attempt as append-only evidence, leaves variance batches unclaimed for retry, and prevents duplicate bank-line links. Chargeback cases now use explicit allowed transitions and append-only event history with evidence requirements. Runtime database, API, browser, provider/bank sample and finance acceptance remain pending. Provider refund dispatch and automatic chargeback journals are not included.

## P601 update — Maker-checker journal reversal workflow

P601 adds tenant-scoped reversal requests and review, separate finance approval permission, maker-checker separation, an open-period guard, atomic debit/credit inversion into a new posted reversal journal, and append-only decision evidence. The original posted journal remains immutable. Runtime tests, PostgreSQL migration execution, cross-tenant API validation, Playwright and finance owner acceptance remain open. See root `GAP-REGISTER.md` and `FUTURE-FIX-ROADMAP.md` for the cumulative queue.


## P616 update — 2026-11-15
- Comparator extracted to shared production service and exercised by deterministic P603–P608 fixture tests.
- Remaining: Finance-approved fixture coverage for all real finding variants, criteria-version policy, PostgreSQL/API tenant and permission tests, browser/mobile/accessibility UAT, semantic TypeScript typecheck and production build.


## P617 update — criteria-version-aware reconciliation comparison
- Implemented: P617 comparison wrapper requires equal, non-empty criteria versions; missing/different versions yield NON_COMPARABLE. Preview and persisted comparison routes use the policy.
- No migration required; criteria versions are already included in comparison evidence payloads.
- Remaining: Finance-approved criteria compatibility matrix; real source finding fixtures for P603–P608; PostgreSQL/API/browser runtime tests; semantic TypeScript typecheck; production build; Finance UAT.
- Cross-version compatibility is not inferred. Comparison does not resolve exceptions or mutate financial records.


## P618 assessment
P618 introduces source-derived P603-P608 finding profiles and a provisional same-version-only criteria policy. This is not Finance approval. Cross-version compatibility remains disabled; aggregate findings without entity identities remain non-comparable. Runtime, security, browser and Finance acceptance are still outstanding; production remains NO-GO.


## P619 assessment
New comparison evidence is policy-versioned and fingerprinted using canonical JSON; duplicate submissions are idempotent and replay verification is read-only. Historical rows remain explicitly unversioned. Runtime PostgreSQL, concurrency, security, browser and Finance acceptance are not performed. Production remains NO-GO.


## P624 — Current source and scope reconciliation addendum

The original assessment above is retained as historical context; it is not a complete P624 feature inventory. The current authoritative inventory is `docs/MASTER-FEATURE-TRACEABILITY-MATRIX.md` (57 requirements) and the cumulative gap history is `GAP-REGISTER.md`.

P624 inspected the P623 cumulative source and confirmed:
- 36 API route files.
- 39 API test files in the API test inventory.
- 20 web workspace components.
- 289 SQL migration files.
- The Brand, Distributor and Trade Partners navigation items render the same `TradePortalWorkspace`.
- No separate native mobile application source directory was found.
- Consumer Experience is legally gated in `docs/PRODUCT-SCOPE.md`; no consumer frontend is evidenced.
- The P585 production release gate file has 13 mandatory gates, all `NOT_RUN`.

P624 status was traceability complete only; P626 adds IAM hardening and P627 adds platform tenant lifecycle controls only. Neither phase claims business feature completion or runtime acceptance. The complete product delivery sequence is P624–P642 in `FUTURE-FIX-ROADMAP.md` and `docs/COMPLETE-DELIVERY-PROGRAMME-P624-P642.md`.

Production decision remains **NO-GO**.


## P625 update — Engineering test foundation

P625 adds a repeatable test preflight, fail-closed disposable database helper, actual Express/Supertest test source, identity fixture factories and a PostgreSQL-backed CI workflow. Static checks passed; runtime Vitest/PostgreSQL/Playwright/typecheck/build execution remains blocked or unrun in this environment. No business feature is promoted to E2E complete. P585 release gates remain NOT_RUN and production remains NO-GO.


## P628 assessment addendum — Retail POS
Latest source baseline is `0.628.0-dev`; the master traceability matrix remains the authoritative feature inventory. P628 introduces explicit cashier shift binding for new retail sales and a lock that serializes checkout with shift closure. Historical sales without a shift reference remain reconcilable through the legacy time-window fallback. Retail checkout, sales/refunds and shift workflows remain PARTIAL_FLOW until authenticated PostgreSQL and browser E2E acceptance is executed. Discount/promotion policy is deferred to P630. P585 release gates remain NOT_RUN and production remains NO-GO.


## P630 addendum — catalogue and promotion capability

P630 introduces governed promotion configuration and preview-only evaluation plus future-effective outlet price scheduling. Promotion preview is not wired into checkout and does not increment redemption counters or create financial postings. CAT-001 through CAT-005 remain PARTIAL_FLOW pending runtime DB/browser evidence and complete catalogue, recipe, tax and checkout integration. Production readiness and all P585 gates are unchanged.


## P631 addendum — inventory ledger, FEFO and FIFO costing
P631 adds three-decimal inventory quantity primitives, deterministic FEFO allocation helpers, stricter batch quantity validation, aggregate FIFO cent balancing and movement-linked cost consumption evidence. A finance COGS evidence endpoint is provided for operational reporting only; it does not post a general-ledger journal. INV-001 through INV-004 remain PARTIAL_FLOW pending clean/upgrade PostgreSQL migration tests, ledger/batch/balance reconciliation, authenticated API and browser E2E, cost exception resolution and Finance/Operations UAT. Production remains NO-GO and P585 gates remain NOT_RUN.


## P632 assessment addendum — 0.632.0-dev

P632 introduces supplier payment draft, maker-checker approval, idempotent internal posting, invoice allocations, supplier advance carry-forward/application, and AP ageing in the Procurement workspace. These are subledger-only operations: no provider/bank dispatch or GL journal is generated. Credit/debit notes, supplier-return credit linkage, TDS, AP-to-GL reconciliation, runtime PostgreSQL/browser evidence and production approvals remain open.


## P633 — Payment orchestration addendum

P633 adds idempotent tender allocation, source-row locking and source-total caps for retail/bar payments; validates settlement item gross and fee totals against settlement headers; and makes exact settlement import retries idempotent while rejecting changed payload replays. The master feature traceability matrix remains authoritative. Provider dispatch is not activated, GL journals are deferred to P634, and runtime PostgreSQL/browser/provider acceptance remains open.


## P634 — General ledger and period close addendum

P634 adds exact minor-unit/idempotent manual journals, tenant-scoped journal read APIs, database posting-time balance/account checks, period overlap prevention and independent maker-checker close approval. Close checks no longer directly close a period. Source-to-GL completeness and PostgreSQL/browser/accountant acceptance remain open; FIN-001..FIN-003 remain PARTIAL_FLOW and P585 gates remain NOT_RUN.


## P635 status update
P635 adds immutable tax invoice evidence linked to original retail/bar tax calculation snapshots and period-bounded regulatory export metadata. This is source evidence management, not statutory certification. Jurisdiction-specific invoice/credit-note templates, authority submission and acknowledgements, legal review, PostgreSQL/browser runtime acceptance and tax-to-GL reconciliation remain open.


## P636 status update
P636 adds governed server-side report execution for five approved report codes, tenant/outlet validation, saved report execution and deterministic SHA-256 execution evidence. Reports UI now includes inventory movement and posted-journal P&L summaries and evidence-backed CSV export. Schedule metadata remains inactive configuration; scheduler, delivery, DST/retry guarantees, XLSX/PDF rendering, PostgreSQL/browser runtime acceptance and finance reconciliation remain open. See `MASTER-OPEN-GAPS-REGISTER.md`.

## P637 — Dedicated Brand Portal assessment

Version: `0.637.0-dev`

P637 separates the Brand Portal from the shared Trade Portal and adds brand profile management, controlled asset URI registration, active relationship-based outlet eligibility, campaign draft/submission/platform review/activation with legal approval reference, and outlet campaign evidence claims with brand review. Profile/campaign review and portal audit evidence are append-only. Claim review does not create payables or payouts. Outstanding work includes migration/API/DB/browser runtime acceptance, full tenant/outlet IDOR and role tests, secure binary asset lifecycle, brand verification/KYC, privacy-safe analytics, claim fraud/retention controls, and Brand/Legal/Finance UAT. See `MASTER-OPEN-GAPS-REGISTER.md` for BRD-637-01..13. Production remains NO-GO.


## P639 update — CRM, loyalty and consumer experience

P639 source implementation adds customer CRM workspace, consent evidence, sale-linked loyalty earn/redeem/refund reversal, basic segments, privacy request intake and feature-flagged jurisdiction-gated read-only consumer discovery. Loyalty expiry/tier accounting, all-channel sale/refund integration, full privacy execution, consumer frontend and runtime/legal acceptance remain open. Production remains NO-GO; consult the P639 delivery report and master gap register.
