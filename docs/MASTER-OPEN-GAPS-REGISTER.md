# Cumulative Gap Register — P513–P644

This register extends the P513–P559 cumulative register. All prior unresolved gaps remain open unless a phase report explicitly closes them.

## P560 — SQL Candidate Triage

**Status:** Static triage complete; live security acceptance open.

- 260 P559 candidates triaged: 1 global/reference/auth allowlist, 71 schema-unresolved, 188 tenant-bearing-table review.
- The 188 candidates are not confirmed vulnerabilities; each requires query-path, join, parent-ownership and runtime fixture review.
- No production SQL was modified.

### Open P560 actions
1. Trace candidate SQL through handlers, services, repositories, joins, transactions and background jobs.
2. Execute authenticated cross-organisation and cross-outlet denial tests using disposable PostgreSQL fixtures.
3. Verify nested child-resource ownership, exports and report scoping.
4. Run Playwright, penetration, backup/restore and production acceptance suites.

## Carried-forward production gates
- Live PostgreSQL migration and role-grant comparison.
- Authenticated API allow/deny matrix and cross-tenant/outlet IDOR tests.
- Full resource ownership review and SQL runtime verification.
- Tax/excise legal and finance approval; payment provider certification; accounting reconciliation.
- Hardware attestation, offline alcohol posting controls, integration egress/provider certification.
- Distributed rate limiting, complete audit coverage, backup/restore drills, load/failover and penetration tests.
- UAT, browser E2E and signed pilot/go-live acceptance.

**Release decision: NO-GO.**

## P561 — Tenant-scope remediation for selected high-risk updates

| ID | Finding / work item | Status |
|---|---|---|
| P561-01 | Bar KOT status mutation repeats organisation predicate | CLOSED — static source assertion |
| P561-02 | Offline recovery triage mutation repeats organisation predicate | CLOSED — static source assertion |
| P561-03 | Finance journal posting mutation repeats organisation predicate | CLOSED — static source assertion |
| P561-04 | Retail sale refund status mutation repeats organisation predicate | CLOSED — static source assertion |
| P561-05 | Outlet shift close mutation repeats organisation predicate | CLOSED — static source assertion |
| P561-06 | Runtime cross-organisation and cross-outlet tests for these paths | OPEN |
| P561-07 | Remaining P560 tenant-bearing-table review queue (188 candidates) | OPEN |
| P561-08 | Remaining P560 schema-unresolved review queue (71 candidates) | OPEN |
| P561-09 | Full SQL/ORM/background-job tenant ownership audit | OPEN |
| P561-10 | Independent penetration test and production security sign-off | OPEN |

P561 changes are defence-in-depth: each target row was already selected/created under organisation context in its transaction. The new predicates constrain the subsequent UPDATE independently. Static source assertions do not prove runtime DB isolation. Production remains NO-GO.


## P562 — Tenant-scope remediation for shift reconciliation reads

| ID | Finding / work item | Status |
|---|---|---|
| P562-01 | Retail tender aggregation constrains payment and sale organisation plus outlet | CLOSED — static source assertion |
| P562-02 | Bar tender aggregation constrains payment and ticket organisation plus outlet | CLOSED — static source assertion |
| P562-03 | Shift cash movement aggregation constrains organisation, outlet and shift | CLOSED — static source assertion |
| P562-04 | Retail and bar cash refund aggregation constrains organisation and outlet | CLOSED — static source assertion |
| P562-05 | Parameter bindings use authenticated organisation context | CLOSED — static source assertion |
| P562-06 | PostgreSQL reconciliation fixtures and cross-tenant/outlet runtime tests | OPEN |
| P562-07 | Remaining P560 tenant-bearing-table review queue (188 candidates) | OPEN |
| P562-08 | Remaining P560 schema-unresolved review queue (71 candidates) | OPEN |
| P562-09 | Full SQL/ORM/background-job ownership audit and Playwright acceptance | OPEN |
| P562-10 | Independent penetration test and production security sign-off | OPEN |

P562 is a narrow source-level remediation of eight SELECT statements across shift preview and close reconciliation. Static checks do not establish runtime database isolation. Production remains NO-GO.


## P563 — Inventory & procurement tenant predicate hardening

| ID | Finding / work item | Status |
|---|---|---|
| P563-01 | Inventory balance product join matches stock balance organisation | CLOSED — static source assertion |
| P563-02 | Inventory batch product join matches batch organisation | CLOSED — static source assertion |
| P563-03 | Stock transfer list outlet joins match transfer organisation | CLOSED — static source assertion |
| P563-04 | Stock transfer detail child lines join through organisation-scoped parent and same-org product | CLOSED — static source assertion |
| P563-05 | Purchase order supplier and approval joins match parent organisation | CLOSED — static source assertion |
| P563-06 | Purchase-order line existence and receipt-line lookups bind to organisation-scoped parent | CLOSED — static source assertion |
| P563-07 | Goods receipt remainder query and purchase-order status update repeat organisation scope | CLOSED — static source assertion |
| P563-08 | PostgreSQL clean-install and runtime inventory/procurement tests | OPEN |
| P563-09 | Authenticated cross-organisation/outlet and foreign child-ID tests | OPEN |
| P563-10 | Concurrent receipt/transfer posting, Playwright and penetration acceptance | OPEN |
| P563-11 | Remaining P560 review queues (188 tenant-bearing candidates; 71 schema-unresolved) | OPEN |

P563 hardens selected inventory and procurement reads using organisation predicates derived from authenticated context and tenant-owned parent records. Static source assertions do not prove runtime isolation, referential integrity or concurrency safety. Production remains NO-GO.

## P564 — Tenant-safe transfer, receipt and stock mutations

| ID | Gap / control | Status | Evidence / notes |
|---|---|---|---|
| P564-01 | Outlet transfer source stock debit repeats organisation/outlet/product scope and checks affected row | CLOSED — static source assertion | `ecosystem.ts`; runtime concurrency test pending |
| P564-02 | Outlet transfer state and child-line mutations bind to organisation-scoped parent | CLOSED — static source assertion | `ecosystem.ts` |
| P564-03 | Stock transfer child-line dispatch/receipt updates bind to organisation-scoped parent | CLOSED — static source assertion | `operations.ts` |
| P564-04 | Stock transfer state updates repeat organisation scope | CLOSED — static source assertion | `operations.ts` |
| P564-05 | Stock balance conflict updates reject cross-organisation conflicting rows in touched flows | CLOSED — static source assertion | Operations, ecosystem and procurement paths |
| P564-06 | Purchase-order submit/reject and approval mutations repeat organisation scope | CLOSED — static source assertion | `procurement.ts` |
| P564-07 | PO line receipt mutation is bound to requested organisation-owned PO | CLOSED — static source assertion | `procurement.ts` |
| P564-08 | Goods receipt posting repeats organisation scope | CLOSED — static source assertion | `procurement.ts` |
| P564-09 | PostgreSQL clean-install and live mutation tests | OPEN | Not run in this environment |
| P564-10 | Concurrent transfer/receipt, duplicate movement and negative-stock tests | OPEN | Requires disposable PostgreSQL and authenticated API |
| P564-11 | Cross-organisation/outlet foreign child-ID tests | OPEN | Requires runtime fixtures and sessions |
| P564-12 | Playwright, penetration and production security acceptance | OPEN | Not run; production NO-GO |
| P564-13 | Inherited P560 SQL review queues | OPEN | Previously reported 188 tenant-bearing candidates and 71 schema-unresolved candidates; require continued triage |

P564 strengthens selected write paths but does not establish end-to-end tenant isolation or accounting/inventory consistency without runtime acceptance. Production remains NO-GO.

## P565 — Inventory ledger integrity and stock movement reconciliation

| ID | Gap / control | Status | Evidence / notes |
|---|---|---|---|
| P565-01 | Read-only diagnostics detect stock movement rows whose outlet/product organisation differs from movement organisation | CLOSED — static SQL review | `scripts/p565-stock-ledger-reconciliation.sql`; query not executed against live PostgreSQL |
| P565-02 | Read-only diagnostics detect stock balance rows whose outlet/product organisation differs from balance organisation | CLOSED — static SQL review | Same diagnostic script |
| P565-03 | Duplicate document/product/type movement references are reported for manual review | CLOSED — static SQL review | No unique constraint added because split/partial movements may be legitimate |
| P565-04 | Balance-to-movement reconciliation candidates are reported | CLOSED — static SQL review | Opening balances and adjustment semantics mean differences are not automatically defects |
| P565-05 | Inventory batch receipt-to-movement reconciliation candidates are reported | CLOSED — static SQL review | Historical batch paths may not be one-to-one |
| P565-06 | Existing receipt, adjustment, goods receipt, refund and offline paths statically checked for movement writes | CLOSED — 11/11 source assertions | Does not prove every stock mutation in the entire codebase is ledger-backed |
| P565-07 | PostgreSQL execution of reconciliation diagnostics and fixture-based expected results | OPEN | Requires disposable/staging PostgreSQL |
| P565-08 | Idempotency guarantees for all stock movement posting paths | OPEN | No global idempotency key exists across all legacy reference types; duplicate candidates require workflow-by-workflow review |
| P565-09 | Opening balance import/cutover baseline and movement sign semantics | OPEN | Required before treating balance-vs-ledger deltas as accounting-grade reconciliation |
| P565-10 | Concurrent posting, retry, cross-tenant/outlet runtime tests, Playwright and penetration testing | OPEN | Not run; production remains NO-GO |
| P565-11 | Inherited P560 SQL review queues | OPEN | Previously reported 188 tenant-bearing candidates and 71 schema-unresolved candidates; continue triage |

P565 adds read-only reconciliation diagnostics and static source assertions. It does not add a global uniqueness constraint or mutate existing inventory data. Duplicate movement candidates and balance deltas require domain-aware review because partial receipts/transfers, opening balances and adjustments can produce legitimate non-one-to-one relationships. Production remains NO-GO.


## P566 — Inventory Movement Idempotency & Retry-Safe Posting

| ID | Gap / deliverable | Status | Notes |
|---|---|---|---|
| P566-01 | Source-event-line idempotency columns | Implemented | Nullable columns preserve existing movement history |
| P566-02 | Organisation/outlet-scoped unique key | Implemented | Partial unique index; legacy NULL keys remain valid |
| P566-03 | Stable payload fingerprint | Implemented | SHA-256 over organisation, outlet, product, type, quantity and reference |
| P566-04 | Append-once service helper | Implemented | Identical replay returns existing movement; changed payload conflicts |
| P566-05 | Unit regression tests | Authored; execution pending | Vitest tests added |
| P566-06 | Adoption by retail/bar/transfer/receipt/refund/offline workflows | OPEN | Must be integrated workflow by workflow |
| P566-07 | PostgreSQL clean-install/upgrade migration execution | OPEN | Not executed in this environment |
| P566-08 | Concurrent duplicate-posting runtime tests | OPEN | Requires disposable PostgreSQL |
| P566-09 | Full tenant/outlet IDOR and browser acceptance | OPEN | Carry-forward security gate |
| P566-10 | Production security and operational sign-off | OPEN | Production remains NO-GO |

### P566 design note
The idempotency identity is per source event line, not per document. This avoids incorrectly collapsing legitimate partial receipts, split transfers, or multiple product lines. The helper only appends `stock_movements`; balance mutation and source document state remain the caller's responsibility inside the same transaction.


## P567 — Stock Movement Idempotency Workflow Integration

| ID | Workflow / acceptance item | Status | Notes |
|---|---|---|---|
| P567-01 | Retail checkout movement append-once | Implemented | Sale ID + line index |
| P567-02 | Bar checkout movement append-once | Implemented | Ticket ID + line index |
| P567-03 | Offline retail and bar movement append-once | Implemented | Source event ID + line index |
| P567-04 | Transfer dispatch and receipt movement append-once | Implemented | Transfer line ID + direction |
| P567-05 | Stocktake approval movement append-once | Implemented | Stocktake line ID |
| P567-06 | Inventory batch receipt movement append-once | Implemented | Batch ID |
| P567-07 | Goods receipt movement append-once | Implemented | Persisted receipt-line ID |
| P567-08 | Manual stock receipt endpoint | OPEN | Needs stable client/source idempotency key |
| P567-09 | Manual stock adjustment endpoint | OPEN | Needs stable client/source idempotency key |
| P567-10 | Open-bottle source movement | OPEN | Needs stable opening event identity |
| P567-11 | Goods receipt request-level replay | OPEN | New receipt creation on retry needs request idempotency |
| P567-12 | Vitest, PostgreSQL and concurrent posting acceptance | OPEN | P566 Vitest attempt blocked by executable permission; runtime not run |
| P567-13 | Tenant/outlet IDOR, Playwright and penetration testing | OPEN | Production security gate |

### P567 design note
The helper is invoked inside the existing transaction and does not mutate stock balances. Movement-level replay protection is not equivalent to end-to-end API request idempotency. Goods receipt request replay and the manual receipt/adjustment/open-bottle APIs remain incomplete.

## P568 — Complete Stock Movement Idempotency & Concurrency Protection

| ID | Gap / acceptance item | Status | Notes |
|---|---|---|---|
| P568-01 | Manual stock receipt request idempotency | Implemented — static verified | Requires `Idempotency-Key`; balance increments only when append-once movement is created |
| P568-02 | Manual stock adjustment request idempotency | Implemented — static verified | Signed delta included in movement fingerprint; replay returns before applying delta |
| P568-03 | Open-bottle opening request idempotency | Implemented — static verified | Stable key maps to source movement and original bottle; balance debited only on first request |
| P568-04 | Goods receipt request-level idempotency | Implemented — migration/static verified | Migration 244 persists key/fingerprint and unique org/outlet scope; identical replay returns original receipt |
| P568-05 | Changed-payload key reuse rejection | Implemented — static verified | Movement helper and goods-receipt fingerprint reject changed payloads |
| P568-06 | Client rollout for Idempotency-Key headers | OPEN | Update web/POS clients; preserve key across network retries |
| P568-07 | PostgreSQL migration execution and transactional replay tests | OPEN | Docker/PostgreSQL unavailable in this environment |
| P568-08 | Concurrent same-key/same-payload and same-key/different-payload tests | OPEN | Requires staging PostgreSQL and parallel HTTP requests |
| P568-09 | Vitest and semantic TypeScript typecheck | OPEN | Vitest and workspace dependencies/types not installed in this environment |
| P568-10 | Refund and legacy ecosystem stock movement request-level audit | OPEN | `settlements.ts` and `ecosystem.ts` need dedicated source identity and balance coupling review |
| P568-11 | Tenant/outlet IDOR, browser E2E, penetration, load/failover | OPEN | Production security/operational gate |

### P568 design note
P568 protects the balance/source mutations as well as the stock movement append for the targeted workflows. It requires client-generated stable keys on the four request types. The goods receipt endpoint locks the purchase order before checking its request key, so concurrent receipt attempts for the same PO serialize. Static assertions and migration review pass, but database execution and concurrent runtime tests remain outstanding. Production remains NO-GO.

## P569 — Refund Idempotency & Stock-Write Audit

| ID | Finding / work item | Status |
|---|---|---|
| P569-01 | Retail refund request-level idempotency key and payload fingerprint | CLOSED — source/static assertion; runtime DB acceptance open |
| P569-02 | Bar refund request-level idempotency key and payload fingerprint | CLOSED — source/static assertion; runtime DB acceptance open |
| P569-03 | Identical refund replay returns original result; changed payload conflicts | CLOSED — source/static assertion; concurrent PostgreSQL test open |
| P569-04 | Retail refund restock movement uses append-once ledger helper | CLOSED — source/static assertion |
| P569-05 | Outlet-transfer dispatch/receipt use stable line-level append-once keys | CLOSED — source/static assertion |
| P569-06 | Direct stock movement inserts outside centralized helper | CLOSED — static source audit finds one insert site in helper |
| P569-07 | PostgreSQL migration execution, concurrent retry and rollback tests | OPEN |
| P569-08 | API/browser E2E, tenant/outlet IDOR and penetration testing | OPEN |

### P569 client compatibility
Both retail and bar refund POST endpoints now require `Idempotency-Key` (16–120 characters). Clients must reuse the same key and payload for retries. Changed payload under the same key returns HTTP 409. Historical refund rows remain compatible because migration columns are nullable.

### P569 carried-forward gaps
- P568 manual receipt/adjustment/open-bottle/goods-receipt retry protections require PostgreSQL concurrency and runtime validation.
- Vitest and semantic typecheck have not been verified in this environment.
- P560 SQL ownership review, role/API runtime matrix, tenant/outlet IDOR, Playwright, penetration, backup/restore, load/failover and pilot sign-off remain open.
- Statutory tax/excise approval, payment provider certification, accounting reconciliation, hardware attestation, offline alcohol posting controls and integration egress/provider certification remain open.

**Release decision: NO-GO.**

## P570 — Stock Ledger Reconciliation & Integrity Exceptions

| ID | Work item | Status | Notes |
|---|---|---|---|
| P570-01 | Organisation/outlet-scoped reconciliation run and exception schema | Implemented — migration static verified | Migration 246; PostgreSQL execution open |
| P570-02 | Compare active-product stock balances with classified movement totals | Implemented — static verified | Read-only service; no stock mutation |
| P570-03 | Detect balance variance, missing balance row and negative balance | Implemented — static verified | Exceptions are investigation signals, not automatic corrections |
| P570-04 | Detect adjustment movements with unknown sign | Implemented — static verified | Legacy ADJUSTMENT rows store positive quantity without sign; excluded from arithmetic |
| P570-05 | Reconciliation run history and exception listing | Implemented — static verified | Organisation/outlet filters |
| P570-06 | Controlled exception status and resolution notes | Implemented — static verified | Requires inventory:adjust; does not itself correct stock |
| P570-07 | Verified opening balance / migration baseline | OPEN | Pre-ledger stock must be established before variance is treated as definitive |
| P570-08 | Persist signed adjustment direction for new movements and migrate legacy history | OPEN | Schema/service contract change required; do not infer legacy sign |
| P570-09 | PostgreSQL migration and API integration/rollback tests | OPEN | Runtime not executed in this environment |
| P570-10 | Concurrent runs, tenant/outlet IDOR, browser E2E and penetration tests | OPEN | Security acceptance gate |
| P570-11 | Vitest and semantic TypeScript typecheck | OPEN | Workspace runtime dependencies not verified |

### P570 interpretation note
The reconciliation engine does not assume that the sum of all ledger movements equals current stock when an opening balance is absent. It flags unclassified adjustment records and documents the baseline limitation. It is intentionally read-only and never repairs stock automatically.

**Release decision: NO-GO.**

## P571 — Stock Ledger Foundation & Signed Adjustment Direction

**Implemented (static source):**
- Added `stock_movements.adjustment_direction` (`INCREASE` / `DECREASE`) for adjustment movements. New manual and stocktake adjustment paths persist the sign explicitly; the signed direction is included in the idempotency fingerprint.
- Added one-time organisation/outlet opening balance snapshots with immutable product-level quantity lines and actor/reason evidence.
- Reconciliation now starts from the captured opening quantity and applies subsequent inbound, outbound and signed adjustment movements. Legacy adjustments without a direction remain explicitly unclassified.
- Added `POST /inventory/opening-balance-snapshots` protected by `inventory:adjust`. It captures current stock balances once and does not mutate them.

**Open / acceptance required:**
1. Execute migration 247 against clean and upgraded PostgreSQL databases; verify existing legacy adjustments remain accepted and new adjustment inserts require direction.
2. Confirm all other adjustment writers and external import paths supply `adjustment_direction`; run a repository-wide and database-level audit.
3. Validate snapshot capture under concurrent stock writes. The outlet lock serializes snapshot creators, but all stock writers must follow compatible outlet/product locking for a consistent point-in-time baseline.
4. Validate arithmetic against controlled fixtures covering every movement type, opening balances, adjustments, transfer pairs, refunds, and historical cutover.
5. Add authenticated API tests for baseline permission, duplicate baseline rejection, cross-tenant/outlet access, and reconciliation variance correctness.
6. Decide the controlled process for correcting an incorrect opening baseline; current snapshot is immutable and requires a separately governed superseding-baseline design.
7. Vitest, semantic typecheck, PostgreSQL runtime, Playwright, concurrency, IDOR and penetration testing remain open.

**Release decision: NO-GO.** Static checks do not establish database/runtime correctness.


# P572–P574 additions (2026-11-10)

## P572 — Stock snapshot serialization
**Implemented:** advisory transaction lock shared by stock movement inserts and opening-balance capture; snapshot capture obtains lock before reading balances; PostgreSQL catalog acceptance script provided.

**Open / unverified:**
- PostgreSQL migration execution not run in this environment.
- Two-session lock ordering and transaction rollback behaviour need live database tests.
- Existing writers that mutate `stock_balances` without inserting `stock_movements` in the same transaction must be audited; advisory trigger only serializes ledger-backed movement transactions.
- Snapshot API/UI needs authenticated browser acceptance.

## P573 — Reconciliation cutoff integrity
**Implemented:** reconciliation now locks the outlet ledger scope, records a database cutoff timestamp and baseline snapshot ID, and limits movement arithmetic to that cutoff. Added indexes for reconciliation and legacy unsigned adjustment triage.

**Open / unverified:**
- Live PostgreSQL fixture tests for every movement type and timestamp boundary.
- Verify movement timestamps and transaction commit ordering under production isolation settings.
- Legacy unsigned adjustments require source-document evidence and a controlled historical remediation; no sign is inferred.
- Reconciliation exception status history is not yet a fully append-only event stream; current exception row stores latest status/reviewer fields.

## P574 — Variance correction workflow
**Implemented:** idempotent correction requests; maker-checker approval/rejection; database scope guard; signed append-once adjustment; atomic balance update; negative-stock prevention.

**Open / unverified:**
- Live concurrent approval/replay tests and DB constraint execution.
- Business UI for correction queue, evidence attachments, approval/rejection and audit history is not implemented in these phases.
- Approval permissions currently reuse `inventory:adjust`; a dedicated `inventory:variance-correct:approve` permission and role matrix review may be preferable before production.
- Rejection and approval reviewer audit should be expanded to a dedicated immutable event table.
- Request idempotency currently scopes the key to organisation/outlet, and route replay fingerprint protects changed payload; API-level concurrency tests remain open.
- Need authenticated role-based E2E, tenant/outlet IDOR, security and UAT acceptance.

## P572–P574 production gates
- PostgreSQL migration execution and clean-install/upgrade validation.
- Two-session advisory-lock tests for movement vs baseline and movement vs reconciliation.
- Concurrent correction approval and duplicate request tests.
- Vitest and semantic TypeScript typecheck.
- Browser E2E and UI workflow acceptance.
- Tenant/outlet/resource IDOR and penetration testing.
- Finance/operations approval of physical baseline and correction policy.

**Release decision remains NO-GO.** Static source checks do not constitute runtime or production acceptance.


# P575–P578 additions (2026-11-10)

## P575 — Inventory valuation and FIFO cost layers
**Implemented:** FIFO inventory cost layers; locked FIFO consumption rows and source-event idempotency; accepted goods receipts create cost layers; retail and bar checkout stock consumption allocates FIFO cost; manual receipts and inventory batches accept optional unit cost; unpriced receipts create visible cost exceptions; supplier returns consume FIFO cost; valuation and cost-exception read APIs.

**Open / partial:**
- Stock transfer dispatch/receipt does not yet carry FIFO layer cost allocations from source outlet to destination outlet.
- Opening-balance snapshot does not import independently verified opening unit costs; opening inventory remains unvalued until cost layers are loaded with evidence.
- Retail refund restocking does not yet restore original cost layer cost basis.
- Open-bottle/bar peg depletion and breakage costing need bottle/volume cost conversion and full reconciliation.
- COGS cost is allocated to source events, but automatic journal posting to the P536 COGS mapping is not wired into every sale/refund/transfer transaction.
- No landed-cost allocation for freight, duties or other procurement charges.
- Cost exception review/resolution UI and costing method approval (FIFO vs statutory/finance policy) remain open.
- Runtime valuation fixture tests and finance sign-off are not run.

## P576 — Procurement completion and supplier returns
**Implemented:** supplier return draft/list/approve/post endpoints; maker-checker approval; stock balance decrement and explicit `SUPPLIER_RETURN` movement; FIFO cost consumption evidence; partial GRN/accepted/rejected quantities and purchase order PART_RECEIVED/RECEIVED state retained; existing GRN idempotency preserved.

**Open / partial:**
- Supplier return posting is not yet integrated with supplier credit-note issuance, accounts payable settlement or automatic PURCHASE/REFUND journal posting.
- Supplier invoice three-way match runtime fixtures, discrepancy workflow and supplier credit note reconciliation remain to be accepted.
- Freight/landed costs and multi-currency supplier invoice handling are not implemented.
- Carrier tracking and proof-of-delivery runtime acceptance remain open.
- Procurement/supplier-return UI and authenticated browser E2E are not delivered in this grouped source phase.
- Supplier return and GRN PostgreSQL concurrency tests are not run.

## P577 — Refund, settlement and financial reconciliation
**Implemented:** bank statement line import with organisation/outlet validation and duplicate protection; manual settlement batch matching with amount variance; exact matches update settlement batch to BANK_CONFIRMED; chargeback case creation/list/status workflow; tenant/outlet validation for tender allocation references.

**Open / partial:**
- No direct bank feed/statement file parser, secure bank connector or bank account verification.
- Matching compares statement line amount and currency to settlement net amount/currency and enforces one bank statement line per settlement batch; reference/date matching and runtime validation remain open.
- Provider fee accounting and settlement journals are not automatically generated from every settlement batch.
- Chargeback outcomes do not yet automatically create accounting journals, tender lifecycle updates or refund reversals.
- Provider sandbox certification, live webhook end-to-end and bank reconciliation acceptance are open.
- UI, authenticated E2E, concurrency and security tests are not run.

## P578 — Financial statements and period close controls
**Implemented:** profit and loss, balance sheet (including current earnings in equity reconciliation), cash/bank movement report, inventory valuation and cost-exception APIs; non-postable/inactive accounts rejected by manual journal posting; period close check evidence records trial balance totals, individually unbalanced journal count, unresolved payment exceptions and unresolved cost exceptions; close blocked when checks fail.

**Open / partial:**
- Cash-flow endpoint is a direct cash/bank account movement summary, not a complete IAS/Ind AS indirect cash-flow statement with working-capital and non-cash adjustments.
- Financial statement mapping/classification, retained earnings opening balances, comparative periods, outlet consolidation and audit-ready statement exports need finance acceptance.
- Period close runtime validation, reversal workflow UI, locked-period negative tests and accounting source-to-journal completeness remain open.
- Existing automated accounting mappings require finance-approved chart of accounts and end-to-end source posting for each event type.
- No semantic TypeScript check, Vitest, PostgreSQL, browser E2E or finance UAT was run.

## P575–P578 production gates
- PostgreSQL migration clean install/upgrade and live data fixtures for FIFO, procurement, settlements, journals and statements.
- Concurrency tests for FIFO layer consumption, GRN retries, supplier return posting, bank matching and period close.
- Automatic COGS and supplier/settlement/refund accounting integration with approved mappings.
- Transfer/opening/refund/open-bottle cost basis completion and cost exception resolution.
- Full bank/provider certification, finance statement acceptance and audit exports.
- Browser E2E, tenant/outlet IDOR, penetration testing, load tests, backup/restore drills and legal/finance UAT.

**Release decision remains NO-GO.** Source-level implementation and static checks do not prove runtime accounting correctness or regulatory acceptance.

---

## P579 — Regulatory reporting and product-lot traceability (2026-11-10)

**Implemented in source:**
- Immutable report-run evidence with SHA-256 hash, row count, date range, organisation/outlet scope and creator.
- Excise decision, licence status, dry-day order and compliance exception report endpoints, plus report history.
- Product lot traceability links bind product, outlet, stock movement, lot, supplier reference, manufacture/expiry dates and quantity. The API verifies that the product and movement are in the organisation and same outlet/product before recording.
- Expiry-window, product, outlet and lot filters for traceability lookups.
- New permission codes and API permission gates; routes are mounted in the API.

**Remaining gaps / acceptance evidence required:**
- No dedicated web UI for regulatory report builder, traceability entry, lot search or recall workflow.
- Report payload is JSON; CSV/PDF export, scheduled delivery and regulator-specific statutory layouts are not implemented in this phase.
- Traceability links are manually recorded against existing stock movements; they are not yet automatically created by every GRN/transfer/return/production flow.
- No FEFO enforcement, lot-level stock decrement, automated quarantine/recall propagation or supplier-to-customer recall drill.
- Legal/regulatory review and confirmation of applicable statutory report formats remain external acceptance gates. No statutory rates/rules were invented or seeded.
- PostgreSQL migration execution, API integration tests, tenant/outlet negative tests and browser acceptance were not run in this environment.

## P580 — POS device operations and offline synchronisation controls (2026-11-10)

**Implemented in source:**
- Append-only device health evidence with health status, app/platform versions, battery, free storage, local-event timestamp and queue depth.
- Health reports are accepted only for an organisation-owned cryptographically TRUSTED device and organisation-owned outlet.
- Tenant-scoped latest-health query and role permission controls.
- Durable offline sync high-watermark checkpoint updated in the same database transaction as successful batch intake; high-watermark is monotonic and linked to the exact offline device, outlet and batch with composite foreign keys.
- Checkpoint read API and operational diagnostics; existing duplicate/conflict handling and sync audit are retained.
- Offline sales/checkouts remain quarantined for review; no financial or stock posting was enabled.

**Remaining gaps / acceptance evidence required:**
- `max_seen_sequence` is a maximum observed sequence, not a contiguous acknowledged cursor; missing sequence detection and gap-repair protocol remain to be implemented before clients may safely discard local events.
- No native iOS/Android/Windows/macOS device agent, signed heartbeat payload, hardware-backed attestation, secure clock, or device-specific encrypted local queue is delivered by these API/database changes.
- No UI dashboard for fleet health, offline queue review, conflict resolution or checkpoint inspection.
- No automated retention/alerting policy for stale devices, low battery/storage, prolonged offline periods or growing queues.
- Live PostgreSQL concurrency, network interruption/replay, device revocation during sync, browser/mobile E2E and penetration tests remain unrun.
- Offline alcohol sale posting remains disabled pending legal, device-attestation and end-to-end acceptance.

## Cumulative production gate after P580

**Status: NO-GO for production.** Static source checks passing does not prove deployed behaviour. Remaining critical gates include statutory/legal approval and tax configuration; finance-approved accounting and reconciliation; provider sandbox certification; hardware-backed device attestation; offline contiguous sequence/repair and business acceptance; full UI coverage; PostgreSQL migration/runtime tests; tenant/role/IDOR security tests; backup/restore, load/failover and penetration tests; and signed pilot/UAT approval. Live payment capture, outbound provider dispatch and offline alcohol financial posting remain disabled.


---


# P581–P583 Cumulative Gap Register Addendum

## P581 — Reporting and BI governance
**Implemented:** saved report definitions; five supported report types; pause/archive lifecycle; schedule metadata and cron syntax validation; tenant-scoped execution evidence; SHA-256 payload integrity evidence; bounded JSON evidence export.

**Open gaps:** scheduled job runner and timezone/DST execution; CSV/XLSX/PDF renderers; report parameter schema validation against each report's real query; dashboard UI and drill-downs; cross-outlet consolidation with elimination rules; report snapshot reproducibility/versioned query definitions; finance-approved reconciliation of gross POS figures to posted GL revenue; email/storage delivery integrations; report row-level data classification and retention policy; runtime and browser acceptance.

## P582 — Provider adapters and certification
**Implemented:** provider event contract assessment for accounting export, ERP, delivery, CRM, data warehouse and custom; HTTPS scheme check; URL credential rejection; obvious localhost/local destination rejection; event allowlist; idempotency key validation; payload hash; tenant-scoped certification evidence/history. Dispatch is explicitly disabled.

**Open gaps:** DNS resolution and rebinding-resistant egress allowlist; complete IPv4/IPv6 private/link-local/multicast/reserved address blocking; redirect blocking; network-layer egress proxy; TLS pinning/certificate policy; provider-specific OAuth/API-key/signature adapters; signed canonical payloads; real provider sandbox certification; durable leased worker, bounded retries/backoff, dead-letter queue, replay and operator controls; delivery receipts and reconciliation; secret vault integration/rotation; outbound dispatch security review and production approval.

## P583 — Security and reliability hardening
**Implemented:** PostgreSQL-backed atomic shared auth rate-limit bucket; hashed path/IP key; fail-closed response when limiter storage is unavailable; append-only database trigger for security audit rows; expiry index for rate-limit bucket cleanup.

**Open gaps:** rate-limit bucket cleanup job and retention controls; gateway/WAF controls and trusted-proxy/IP spoofing review; per-account/device/IP adaptive throttles and distributed denial-of-service controls; database performance/load and lock-contention testing; audit coverage completeness and bypass review; audit partitioning, retention/legal hold and external SIEM export; encryption/key rotation review; secrets management; penetration testing, tenant IDOR matrix, dependency/container scans, backup/restore and multi-zone failover drills; operational alerts and SLO validation.

## Cross-phase runtime and acceptance gaps
PostgreSQL migrations were not executed in this environment. Docker and `psql` are unavailable. API semantic typecheck is blocked by missing workspace dependencies/type packages (`@types/node`, `pg`, `vitest`). TypeScript syntax transpilation passed, but this is not equivalent to a semantic typecheck. API integration, UI/mobile E2E, concurrency, load, provider sandbox, security penetration testing, finance/legal UAT and pilot sign-off remain NOT RUN. Production remains NO-GO.

## Safety gates retained
- Live payment capture remains disabled.
- Outbound provider dispatch remains disabled.
- Offline alcohol financial posting remains disabled.
- No statutory tax/excise rates are asserted as legally approved by this release.


---

# P584–P585 Gap Register Addendum


## P584 — E2E, UAT and business acceptance
Implemented: comprehensive acceptance plan, evidence template, environment/build/migration/actor/tenant evidence fields, API health/readiness runtime smoke runner, and explicit rule that static checks are not runtime acceptance.
Open gaps: actual PostgreSQL migrations, semantic typecheck/build, authenticated API journeys, browser/mobile E2E, tenant/role/IDOR negative matrix, load/concurrency, penetration testing, accessibility acceptance, provider sandbox, backup/restore/failover, finance/legal UAT and pilot acceptance. All remain NOT_RUN or BLOCKED pending a provisioned environment and accountable testers.

## P585 — Pilot and production readiness
Implemented: 13 mandatory release gates with owners/evidence requirements, machine-readable NO_GO manifest, deployment checklist, abort criteria and rollback guidance. Existing final release evidence policy remains authoritative.
Open gaps: all 13 gates remain NOT_RUN; obtain build/typecheck/migration/E2E/security/legal/tax/finance/provider/restore/performance/device/pilot/support/rollback evidence and named approvals. No production deployment or pilot sign-off has occurred.

## Cross-cutting release safety
Live payment capture, outbound provider dispatch and offline alcohol financial posting remain disabled. Production decision is NO_GO. No zero-gap or production-ready claim is made until independent runtime evidence and statutory/business approvals exist.


# P586–P597 and P598 cumulative acceptance addendum

## P586–P597 — Bar tab, KOT, menu, inventory and provider extensions

**Implemented in source per the root assessment and phase records:** unpaid bar tabs and multiple rounds; partial/mixed/equal and item-level split settlement; table hold/reopen/transfer/merge; ticket edits; reasoned KOT reprints; separate-manager approval; station routing; void/restock/wastage disposition; recipes, modifiers, substitutions, batch/FEFO; operator PO/GRN and multi-receipt three-way matching; initial Razorpay bar-tab sandbox order/signature/captured-status verification.

**Remaining acceptance:** combined browser/API/PostgreSQL journeys; physical KDS/printer acceptance; operator UAT; wastage accounting/legal approval; payment provider sandbox certification and failure recovery; retail provider capture/refund; complete settlement and GL posting; historical inventory adjustment remediation; live cross-tenant/role/IDOR tests. Mocked browser tests and API/database tests remain separate evidence layers.

## P598 — Baseline stabilisation and test foundation

**Implemented in source:** aligned version metadata to 0.598.0-dev; changed Docker Compose API/migration PostgreSQL connection configuration to discrete PG variables; added pool support for DATABASE_URL or PG variables; added migration advisory lock and filename/SQLSTATE/diagnostic logging; added API contract/environment configuration tests; added browser session-expiry/RBAC/login/logout tests; added root test commands and P598 static verifier; corrected current-phase and runbook documentation.

**Static checks passed:** P598 verifier 7/7; TypeScript syntax transpilation 297 files with 0 diagnostics; 272 migration files pass static ordering checks; migration preflight passes with known reviewed duplicate prefixes; Compose YAML parsed as five services.

**Open P598 gaps:** npm install did not complete in the build environment; API Vitest, Playwright, semantic typecheck and builds remain unrun. Docker CLI is unavailable here, so Docker build/start and PostgreSQL execution remain unrun. The previously observed local migration exit 1 remains unclassified until `docker compose logs --no-color --tail=300 migrate` identifies the exact migration and PostgreSQL error. The current tests do not constitute a single browser-to-live-PostgreSQL journey; that remains P611.

## Current release safety decision

Production remains **NO-GO**. Live payment capture, outbound provider dispatch, offline alcohol financial posting and AI remain disabled. Legal/tax, finance, provider, security, physical device, restore/failover, performance, support and pilot approvals are external/runtime evidence gates, not documentation-only tasks.


## P599 — Payment Provider Webhook Inbox and Idempotent Intake

**Implemented in source:** Razorpay raw-body HMAC-SHA256 signature verification; required provider event ID; supported event allowlist; durable PostgreSQL webhook inbox; unique provider/event key; payload SHA-256; exact duplicate idempotency; event ID/payload conflict rejection; API unit and route test definitions.

**Not yet runtime accepted:** Migration 273 on clean and upgrade databases; Vitest execution; concurrent duplicate insert integration; provider sandbox retry/replay; reverse-proxy raw-byte/header preservation; production secret management, retention, alerting and independent security review.

**Safety boundary:** P599 webhook intake records verified events only. It does not post payments, refunds, settlements, or journals. Existing server-side payment verification remains authoritative. Live payment capture remains disabled until separately approved.


## P600 — Payment Reconciliation Controls and Chargeback Lifecycle

**Implemented:** Exact-cent and currency bank-to-settlement matching; settlement batch must be provider-matched before bank confirmation; variance does not claim a settlement batch and can be retried; duplicate bank linkage is rejected; append-only bank reconciliation attempt evidence; chargeback state machine; evidence required for submission/adjudication; append-only chargeback event history; tenant-scoped history APIs; policy unit and guarded database test definitions.

**Runtime gaps:** Migration 274 clean/upgrade execution; Vitest; PostgreSQL integration; authenticated API permission/tenant negative tests; Playwright regression; sample provider/bank file acceptance; finance owner approval.

**Not included by P600:** Actual provider refund API dispatch, chargeback representment submission to a provider, automated chargeback journal posting, and bank feed connectivity. These remain future integration/accounting work and must not be represented as completed.


## P601 — Maker-checker financial journal reversal workflow

**Implemented in source:** reversal request for a posted non-reversal journal; duplicate-request protection; independent reviewer permission and maker-checker separation; approve/reject decision; open-period guard; atomic creation of a posted reversal journal with debit/credit inversion; original journal remains unchanged; tenant-scoped request/event APIs; append-only decision evidence.

**Runtime gaps:** migration 275 clean/upgrade execution; Vitest; authenticated permission and cross-tenant tests; concurrent review test; Playwright finance journey; finance owner sign-off. Validate journal date and period policy for backdated corrections.

**Future scope not included:** reversal of reversal/adjustment chain, auto chargeback/refund journals, automated source-to-journal completeness, tax and supplier credit note posting, bank feed automation, full GL close/reconciliation.

## Root-level gap register maintenance policy

This root file is the cumulative source of truth for open/partial work. Every subsequent phase must: (1) append its implemented scope and residual gaps; (2) mark a gap closed only after code and the relevant runtime/business acceptance evidence exist; (3) preserve older unresolved items; (4) cross-reference the prioritised `FUTURE-FIX-ROADMAP.md`; and (5) keep production NO-GO while mandatory gates remain unverified. Phase documents under `docs/` remain detailed implementation records.

## Historical coverage note

The detailed P513–P600 gap record is retained above. Earlier P534–P559 work and its open items are also tracked in the [application assessment and production roadmap](FINAL-PRODUCTION-ROADMAP.md), this documentation set, and prior phase records. Key carried-forward areas include tax/legal approval and multi-state tax fixtures; FIFO costing completeness; supplier returns/AP/credit notes; accounting source mapping, reversals, statements and cash flow; bank/provider reconciliation; offline/device runtime; report scheduling/export; secure provider egress/dispatch; security/pentest/restore; RBAC/tenant IDOR runtime; and end-to-end pilot acceptance. These are not considered closed by P601.


## P603 — General-ledger period reconciliation

**Status:** Source implementation added; static and runtime acceptance pending.

### Implemented
- Period-scoped, organisation-scoped GL reconciliation run.
- Checks posted journals for missing lines and debit/credit imbalance at integer-paisa precision.
- Flags draft journals within the selected accounting date range.
- Flags activity posted to inactive or non-postable accounts.
- Persists run totals and exception evidence in an append-only table.
- Adds finance-manage run endpoint and finance-view history/detail endpoints.
- Does not post, mutate, reverse or write off accounting entries.

### Open P603 actions
1. Execute migration 277 against clean PostgreSQL and an upgraded P602 database.
2. Run Vitest policy tests and authenticated API acceptance tests.
3. Add fixtures for multiple outlets, closed periods, void journals, zero-activity accounts and large monetary totals.
4. Confirm journal status/date inclusion rules with the finance owner.
5. Reconcile each control account to its true subledger (payment clearing, inventory, tax payable, supplier payable, cash/bank). P603 is a GL integrity scan, not yet a true subledger balance reconciliation.
6. Add approved variance resolution/maker-checker workflow only after the finance owner approves the accounting policy.
7. Run cross-tenant/outlet access tests and performance tests on representative ledger volumes.



## P604 — Settlement subledger-to-GL reconciliation

**Status:** Source implementation added; static verification and runtime acceptance pending.

### Implemented
- Period-scoped scan of provider settlement batches.
- Compare each batch gross, fee and net amounts with the mapped SETTLEMENT journal account lines.
- Detect missing active mapping, missing source-posting registry row, missing journal, non-posted journal, and gross/fee/net differences.
- Integer-paisa amount comparison.
- Persist totals and detailed findings in append-only reconciliation-run evidence.
- Tenant-scoped run history/detail APIs with finance permission guards.
- Read-only reconciliation: no journal repairs, postings, write-offs or provider actions.

### Open P604 actions
1. Confirm `p536_source_postings.source_id` is populated with the settlement batch ID for every supported provider/import path; add source-adapter contract tests.
2. Confirm settlement mapping semantics (debit = net payout, fee debit = provider fee, credit = gross clearing) with Finance/CA and validate all existing mapping configurations.
3. Test partial, exception, refunded/disputed items, zero-fee batches, multiple currencies and date boundaries.
4. Add settlement currency grouping and currency-specific rounding rules before enabling non-INR multi-currency reconciliation.
5. Execute migration 278 on clean and upgraded PostgreSQL, Vitest, authenticated role/tenant tests, performance and finance UAT.
6. Extend control-account reconciliation to inventory, tax payable, supplier payable and cash/bank; P604 covers settlement batches only.
7. Add maker-checker variance resolution only after approved accounting policy; current runs are evidence-only.


## P605 — Inventory valuation to GL reconciliation (implemented; runtime acceptance pending)
- Current-state FIFO value is compared with one mapped inventory ASSET control account; historical inventory valuation snapshots are unavailable.
- INR only; multi-currency translation and consolidated inventory control accounts are not supported.
- Separate control accounts by outlet/category/product are not modelled by this run.
- Cost layer/stock balance quantity differences and open cost exceptions are surfaced but not automatically resolved.
- PostgreSQL migration execution, authenticated API/tenant isolation, concurrency, and Finance/CA UAT remain pending.

## P606 — Tax payable subledger-to-GL reconciliation

**Status:** Source implementation added; static verification passed; PostgreSQL/API/Finance acceptance pending.

### Implemented
- Finance-manage endpoint to run a tax reconciliation and finance-view tenant-scoped history/detail endpoints.
- Scans completed retail sales and paid bar tickets with positive tax; compares document tax totals with line-level tax amounts.
- Validates line linkage to immutable P534 tax snapshots and compares each snapshot's `result.taxTotal` with its sale-line tax amount.
- Checks corresponding SALES source-posting registry and journal presence/status and compares the posted tax amount with the source line tax.
- Resolves a single active SALES/REFUND tax-account mapping and validates the account as active, postable LIABILITY.
- Compares cumulative tax subledger amounts with the mapped account's posted GL liability balance; persists append-only run evidence.
- Read-only: no journal posting, correction, write-off or statutory tax-rate changes.

### Open P606 actions
1. Reconcile refund tax reversals, voids, procurement/input taxes, offline records and every other tax-bearing source before treating the mapped GL balance as fully reconciled.
2. Add tax component/jurisdiction breakdowns (CGST, SGST, IGST, excise, cess, VAT) and place-of-supply/interstate fixtures; statutory rates and treatment require Finance/CA/legal approval.
3. Add period-scoped immutable tax subledger snapshots and historical cutoff alignment with GL; current implementation is cumulative through CURRENT_DATE.
4. Validate snapshot `result.taxTotal` representation and line-level tax allocation for bundled/discounted/multi-component products with contract fixtures.
5. Confirm SALES/REFUND tax account mapping policy; current run requires one shared account and does not resolve component-specific payable accounts.
6. Execute migration 280 on clean and upgraded PostgreSQL; run Vitest, authenticated role/tenant tests, browser acceptance, concurrency/performance and Finance/CA UAT.


## P607 — Supplier payable / GRN-to-AP reconciliation
- Implemented read-only AP reconciliation evidence for OPEN and DISPUTED supplier invoices as of a selected date.
- Compares invoice gross totals to posted PURCHASE source journals on the mapped PURCHASE credit account; records missing posting/journal, amount variance, missing posted GRN or MATCHED three-way-match evidence.
- Append-only run table with organisation-scoped history/detail and finance permission guards.
- **Open:** PART_PAID supplier balances cannot be calculated without complete payment allocations; supplier returns lack credit-note/AP journal linkage; payment settlement, supplier advances, TDS/withholding, debit notes, multi-currency and landed-cost accounting remain outside scope.
- **Acceptance:** verify mapping semantics and gross invoice amount with Finance/CA; PostgreSQL clean install/upgrade, authenticated role and tenant tests, browser/runtime tests not run.


## P608 — Cash shift and bank statement-to-settlement reconciliation
- Implemented read-only, append-only reconciliation runs over inclusive date ranges.
- Closed shift declared cash compared with expected cash and denomination count evidence; detects missing/ambiguous counts and variances.
- Bank statement lines compared with linked settlement net amount and currency; requires settlement status `BANK_CONFIRMED`; reports unmatched and inconsistent evidence.
- Organisation-scoped history/detail APIs with finance permissions.
- **Scope boundary:** this is operational shift cash and bank statement-to-settlement evidence, not a full cash/bank GL control-account reconciliation. Expected cash is accepted from the existing shift-close workflow; bank opening/closing balances and cash-to-shift tender reconstruction are not implemented.
- **Acceptance:** PostgreSQL clean install/upgrade, authenticated role/tenant, browser and Finance acceptance not run.


## P609 — Finance reconciliation dashboard and exception governance
- Consolidated organisation-scoped latest-run dashboard for P603-P608.
- Exception register reads stored findings with phase filter and bounded output.
- Maker-checker disposition request/decision workflow with finding SHA-256 fingerprint; requester cannot decide their own request.
- Decision records are append-only; request status permits only one PENDING-to-APPROVED/REJECTED transition, with all other request fields immutable.
- **Important:** disposition is review evidence only, not proof of correction and does not alter source records or post journals.
- **Open:** period-close blocker integration, exception owner/ageing SLA, UI, exports, refresh scheduling, PostgreSQL/API/browser/Finance UAT.


## P610 — Finance period-close reconciliation gates
- Existing period close now checks latest in-period P603-P608 reconciliation runs.
- Exceptions block period close unless a waiver for the exact run and period has independent approval.
- Pending P609 exception dispositions always block close.
- Missing reconciliation runs are warnings, not blockers.
- Period-close reconciliation evidence is stored with SHA-256 hash and tenant scope.
- Waiver requests and decisions use maker-checker; requesters cannot review their own waiver.
- **Important:** waiver approval records accepted risk; it does not correct the exception or change underlying finance data.
- **Open:** runtime PostgreSQL/API acceptance, date-window policy approval, severity/mandatory-run configuration, UI, notifications and Finance UAT.


## P611 — Finance period-close workspace
- Added a period-close control centre in Finance & Accounting with period selection, P603-P608 latest-run overview, waiver request form, independent review queue and close evidence history.
- Added tenant-scoped waiver queue API.
- Close action continues to call the P610 guarded endpoint; UI permission visibility does not replace API authorization.
- Responsive layout and empty/evidence states included.
- **Open:** production web build, authenticated browser tests, mobile/accessibility review, tenant/RBAC acceptance and Finance UAT.

## P612 — Finance exception drill-down and correction evidence

**Status:** Implemented with static verification pending; runtime and Finance acceptance open.

- Added tenant-scoped detail lookup for exact P603–P608 phase/run/finding-index references using a fixed allowlist of source tables.
- Added SHA-256 fingerprinting for the immutable source finding and for each evidence payload.
- Added append-only correction evidence records with evidence type, reference, description, metadata, actor and timestamp. Database trigger rejects UPDATE/DELETE.
- Added Finance workspace drill-down and evidence capture/history.
- Evidence does not resolve an exception or claim the source correction occurred. No source finding, journal, inventory, tax, payment or provider state is mutated.

### Open P612 acceptance actions
1. Apply migration 285 on disposable PostgreSQL and verify trigger, indexes and migration idempotency.
2. Execute authenticated tenant-isolation and permission allow/deny tests for all six source phases.
3. Verify each phase's real JSON finding structure and ensure exact finding round-trip.
4. Run browser, mobile, accessibility and Finance UAT.
5. Define and approve a controlled re-reconciliation / independent resolution policy before any future RESOLVED status is introduced.

## P613 — Controlled reconciliation recheck and independent review

**Status:** Implemented at source level; static and runtime validation recorded in P613 status.

- Added a recheck request linked to an exact P603–P608 source finding and a distinct newer run from the same phase.
- Added organisation-scoped lookup through a fixed phase/table allowlist; both source and candidate snapshots are fingerprinted.
- Added maker-checker review using `finance:period:close`; requester cannot review their own request.
- Added a one-way review state transition and append-only event evidence. Request rows cannot be deleted.
- `RECHECKED_CLEAR` is an independent reviewer attestation only. It does not change the source finding, automatically resolve the exception, clear P609 disposition state, bypass P610 close controls, or post financial entries.

### Open P613 acceptance actions
1. PostgreSQL migration 286 clean-install/upgrade/idempotency and trigger tests.
2. Authenticated tenant-isolation and permission matrix across all six reconciliation source phases.
3. API integration tests for newer-run validation, missing findings, maker-checker, stale snapshot hashes and one-time transition.
4. Finance owner approval of the reviewer attestation semantics and evidence retention policy.
5. Browser/mobile/accessibility UAT and production build/typecheck.

**Production remains NO-GO.**


## P614 — Reconciliation finding identity and comparison

**Delivered:** read-only, tenant-scoped comparator for P603–P608 with conservative phase-specific identities. Outcomes distinguish present, absent, ambiguous and non-comparable findings. Migration 287 adds append-only comparison evidence schema. No finding is automatically resolved.

**Open:** build representative fixtures for every finding variant; confirm identity keys against Finance-owned data contracts; add live PostgreSQL/API/tenant/RBAC tests; record comparison payloads through the audit table in a future integration; browser and Finance UAT. Criteria-version changes require explicit reviewer interpretation.

## P615 — Reconciliation comparison evidence and identity fixtures
- **Delivered:** Finance-managed durable comparison write, tenant-scoped evidence history, source/candidate snapshot hashes, comparison payload fingerprint, duplicate source/candidate identities flagged ambiguous, migration 288.
- **Still open:** Finance-approved fixtures for every emitted P603–P608 finding variant; canonical JSON serialization contract; PostgreSQL/API tenant/RBAC runtime tests; UI evidence history; browser/accessibility/Finance UAT; production build.
- **Safety:** comparison persistence is evidence only; it does not resolve findings or bypass period close.


## P616 update — 2026-11-15
- Comparator extracted to shared production service and exercised by deterministic P603–P608 fixture tests.
- Remaining: Finance-approved fixture coverage for all real finding variants, criteria-version policy, PostgreSQL/API tenant and permission tests, browser/mobile/accessibility UAT, semantic TypeScript typecheck and production build.


## P617 update — criteria-version-aware reconciliation comparison
- Implemented: P617 comparison wrapper requires equal, non-empty criteria versions; missing/different versions yield NON_COMPARABLE. Preview and persisted comparison routes use the policy.
- No migration required; criteria versions are already included in comparison evidence payloads.
- Remaining: Finance-approved criteria compatibility matrix; real source finding fixtures for P603–P608; PostgreSQL/API/browser runtime tests; semantic TypeScript typecheck; production build; Finance UAT.
- Cross-version compatibility is not inferred. Comparison does not resolve exceptions or mutate financial records.


## P618 — Criteria compatibility and finding payload validation
- P618 adds a provisional same-version-only policy for P603-P608. The compatibility matrix is explicitly NOT Finance-approved; no cross-version pairs are enabled.
- Source-derived finding examples are captured, but these are not Finance-approved acceptance fixtures.
- Global/aggregate findings without entity identity remain NON_COMPARABLE even on same-version runs.
- Runtime PostgreSQL/API/RBAC/tenant isolation, production build, browser and Finance UAT remain open.


## P619 — Persisted comparison evidence replay integrity
- P619 versions new comparison evidence with P619 policy and canonical JSON fingerprint algorithm.
- New identical comparison submissions are idempotent; the database unique index protects duplicate fingerprints per organisation.
- A read-only endpoint recomputes source, candidate and comparison fingerprints against immutable source runs.
- Historical P614/P615/P618 rows remain LEGACY_UNVERSIONED and are not retroactively certified.
- PostgreSQL runtime/concurrency, API authentication, RBAC, tenant isolation, browser, production build and Finance UAT remain open.


## P620 — Reconciliation evidence operational review workspace
- Implemented the read-only comparison evidence review panel, status filters, P619 verification action and payload/fingerprint detail view.
- Existing tenant-scoped `finance:view` endpoints are reused; no new database migration or write path was introduced.
- Remaining: authenticated browser verification, responsive/accessibility review, runtime API/database checks, cross-tenant negative tests and Finance UAT.
- Integrity verification is not Finance approval or exception resolution.


## P621 — Finance reconciliation evidence pagination and review scalability
- Added validated, bounded `limit`/`offset` pagination to the tenant-scoped comparison-evidence list endpoint; default 25, maximum 100.
- Added organisation-scoped total count and deterministic `compared_at DESC, id DESC` ordering.
- Preserved `data` row shape and `finance:view`; added pagination metadata.
- Updated Finance workspace with page navigation, refresh/loading state and total count. Integrity status filtering is explicitly page-local.
- No migration, write endpoint, evidence mutation, source-run mutation or financial posting.
- **Open:** PostgreSQL API integration; invalid parameter matrix; cross-tenant count/list tests; stable-page concurrency acceptance; browser/accessibility; semantic typecheck/build; Finance UAT.


## P622 — Comparison evidence API integration test coverage
- Added Supertest/Vitest route tests against the actual Finance automation router for permission denial, pagination defaults/bounds, invalid query values, tenant-scoped list/count query parameters, deterministic ordering and empty results.
- Static contract verifier passed 10/10 checks; P621/P620/P619 regressions also passed.
- **Open:** execute Vitest with installed dependencies; replace mocked auth/storage with authenticated PostgreSQL fixtures for two organisations; test concurrent inserts/page movement; browser/accessibility review; semantic typecheck/build; Finance UAT.
- Mocked tenant assertions are not proof of database-level tenant isolation.

## P623 — PostgreSQL-backed comparison evidence acceptance tests
- Added opt-in PostgreSQL database tests for the comparison evidence schema/indexes, organisation-scoped list/count behaviour, deterministic pagination, per-organisation fingerprint uniqueness and append-only update/delete enforcement.
- Tests require a loopback PostgreSQL URL with a database name containing a `test` segment; data fixtures run inside rollback-only transactions.
- Tenant tests require two existing organisation records; the suite fails closed if the disposable database does not contain them.
- **Open:** execute against a migrated disposable PostgreSQL database; authenticated HTTP route + PostgreSQL end-to-end tenant/RBAC test; concurrent insert/page drift acceptance; browser/accessibility; semantic typecheck/build; Finance UAT.


## P624 — Product requirements traceability and gap reconciliation

**Status:** Traceability baseline completed; all implementation and end-to-end gaps remain open until their target phase meets acceptance.

- Added authoritative 54-row feature matrix in `docs/MASTER-FEATURE-TRACEABILITY-MATRIX.md` with JSON and CSV companions.
- Matrix covers Platform Super Admin/SaaS, identity/RBAC, Retail POS, Bar POS, catalogue, inventory, procurement/AP, payments/settlement, GL/finance, tax/excise, reports, Brand, Distributor, Trade Partner, CRM/loyalty, Consumer, offline, devices, mobile and operations.
- Each row includes a unique requirement ID, source evidence, evidence-based current status, open-gap assessment and target phase.
- Confirmed UI wiring gap: Brands, Distributors and Trade Partners navigation entries all render `TradePortalWorkspace`; dedicated Brand and Distributor user journeys remain open.
- Confirmed no separate native mobile app source directory in the P623 archive.
- Consumer Experience remains legally gated and no dedicated consumer frontend was evidenced.
- Overview contains stale development/planned copy; it must be updated in a later UI/documentation polish phase and is not authoritative evidence of implementation.
- P585 release gate manifest contains 13 mandatory gates; all remain `NOT_RUN` in the reviewed baseline.

### P624 rules
1. Do not mark any requirement complete from route/component/migration presence alone.
2. `BROWSER_API_DB_E2E_VERIFIED` requires real authenticated browser/API/PostgreSQL evidence, including negative and recovery tests.
3. Business, legal, tax, provider, hardware, pilot and production approvals remain separately gated.
4. Matrix rows remain open until the target phase publishes passing evidence. If work is incomplete, add a corrective phase rather than closing the gap.

**Production remains NO-GO.**

## P625 — Engineering and E2E foundation update

**Delivered:** P625 adds repository/test-environment preflight, a fail-closed loopback-only disposable PostgreSQL migration helper, real-Express Supertest contract test source, initial identity fixture factories, a PostgreSQL-backed CI service definition, and P625 static verifier.

**Still open / carried forward:**
1. Runtime dependency installation and API Vitest execution (the local install timed out; Vitest was unavailable).
2. Clean PostgreSQL install/upgrade and database-backed test execution on a disposable `*_test` database.
3. Authenticated API-to-PostgreSQL tenant/outlet/RBAC end-to-end tests, including negative cross-tenant access, concurrency, idempotency and rollback/recovery.
4. Browser E2E against a running API/web/PostgreSQL stack; accessibility and responsive acceptance.
5. Semantic TypeScript typecheck and production build in a fully provisioned environment.
6. Expand domain fixture factories in the phases that consume them (catalogue, tax, suppliers, inventory, payments and accounting); current shared factories cover tenant/outlet/user only.
7. Confirm the CI workflow succeeds on GitHub Actions; defining a workflow is not evidence that it has run.

**Evidence boundary:** P625 static verifier 9/9; TypeScript syntax scan 317 files/0 diagnostics; migration static scan 289 ordered files. No runtime API, PostgreSQL or browser tests passed in this environment. No business feature status was upgraded. P585 gates remain NOT_RUN; production remains NO-GO.


## P626 — Identity, organisation, outlet and RBAC hardening

**Delivered:** JWT subject is now cryptographically verified against the referenced database session owner; required claims are shape-checked; platform-admin privilege is sourced from the current user row rather than trusting the JWT bit; stale account context is rejected; active organisation membership is revalidated; and `POST /auth/switch-organisation` issues a new session only after checking active membership. Added focused session-identity negative tests and a static verifier. No migration was required.

**Still open:**
1. Full authenticated HTTP-to-PostgreSQL tests for session binding, revoked/expired/disabled accounts, stale role and platform-admin demotion.
2. Two-organisation and multi-outlet cross-tenant/outlet IDOR matrix across every protected route.
3. Full browser login, organisation selection/switch, member invitation, role change, outlet assignment and logout/revocation journeys.
4. Password reset, MFA, recovery, session/device management and configured invitation delivery.
5. Review and test all platform-admin routes where organisation context is null; distinguish intended platform-wide actions from tenant-scoped actions.
6. Run semantic TypeScript typecheck, production build, Vitest, disposable PostgreSQL and Playwright suites on a provisioned runner.

**Evidence boundary:** static checks and test source are not proof of live database or browser acceptance. IAM matrix statuses remain `PARTIAL_FLOW`; P585 release gates remain `NOT_RUN`; production remains NO-GO.

## P627 — Platform Super Admin and SaaS tenant lifecycle

**Delivered:** Added a dedicated permission-gated Platform Admin workspace; tenant directory and pending tenant provisioning; reason-required, audited tenant status transitions with terminal CLOSED state; subscription plan catalogue and trial assignment; lifecycle event history; and server-side platform-admin/null-organisation guard. P643 adds modal workflows, paginated tables, tenant member/invitation/audit details, and one-time/revocable tenant-administrator invitation plus acceptance. P644 adds audited tenant member/outlet-access controls, server-enforced supported limits and portal entitlements, manual subscription/invoice/external-transfer-evidence workflows, and internal support cases without impersonation.

**Still open / carry forward:**
1. Execute clean PostgreSQL install and P626→P627 upgrade, migration rerun, transaction rollback and concurrent lifecycle tests.
2. Execute authenticated platform-admin API-to-PostgreSQL tests; prove normal tenant users, suspended/demoted admins, expired/revoked sessions and stale tokens are denied.
3. Execute end-to-end acceptance of tenant administrator invitation role mapping, one-time token/expiry/revocation, existing-account password proof, active-membership denial, suspended/revoked membership reactivation and pending-tenant sign-in behavior; execute P644 member/access and internal support flows on disposable tenants.
4. Execute disposable-PostgreSQL acceptance for P644's enforced limit keys and tenant portal entitlement keys, including concurrency and all create/import paths.
5. Implement provider-based renewal billing, usage metering, proration, tax, payment collection, settlement and dunning in dedicated later phases. P644 invoice/evidence records do not initiate payment; tenant impersonation is intentionally unavailable.
6. Complete browser E2E, responsive/accessibility acceptance, semantic typecheck/build, independent security review and SaaS commercial owner acceptance.
7. Verify tenant suspension/closure effects across active sessions, outlets, devices, offline queues and pending financial operations before any production use.

**Evidence boundary:** P627/P643/P644 source checks do not prove P644 PostgreSQL trigger execution or authenticated browser mutation behavior. PLT-001 and PLT-002 remain `PARTIAL_FLOW` until disposable database/browser acceptance and independent review; P585 release gates remain `NOT_RUN`; production remains NO-GO.


## P628 — Retail Admin and Retail POS

**Delivered:** Added migration 291 to associate new retail sales with the cashier shift that accepted checkout. New retail checkout now requires an open shift and locks that shift row within the transaction, serializing checkout against shift close. A committed idempotent retry is resolved before checking for a currently open shift, so a lost-response retry remains safe after the shift has closed. Shift preview and close prefer the explicit sale-to-shift association, with a legacy time-window fallback for historical sales. Added unauthenticated HTTP boundary test source and a P628 static verifier. Existing POS, catalogue, refund and shift UI workflows are retained.

**Still open / carry forward:**
1. Run migration 291 on empty PostgreSQL and upgrade from P627; test rerun, rollback and FK/index integrity.
2. Execute authenticated retail checkout API-to-PostgreSQL tests: no-open-shift rejection, active-shift success, sale-to-shift association, close-vs-checkout concurrency, insufficient stock rollback, tax snapshot persistence and idempotent retry after shift close.
3. Verify shift preview/close totals with multiple shifts, legacy unlinked sales, refunds, cash movements, mixed tenders and transactions around close boundaries.
4. Complete browser E2E for barcode/SKU lookup, cart edits, split tender, checkout, receipt reprint/print, sales lookup, partial refund, restock allocation and permission denial.
5. Implement and approve discount/promotion and cashier override workflows in P630; no unapproved discount is enabled by P628.
6. Complete return/exchange/void policy, tax reversal, inventory restoration, payment-provider refund and GL posting acceptance in relevant phases.
7. Complete physical barcode scanner, cash drawer, receipt printer, paper-size, offline/reconnect and operator usability acceptance.
8. Run semantic typecheck, production build, Vitest, PostgreSQL and Playwright on a provisioned runner; retain reports.

**Evidence boundary:** P628 static verifier 10/10 and prior P624–P627 static regression scripts pass. Runtime DB/API/browser tests were not run in this environment. RET-001 through RET-004 remain PARTIAL_FLOW. P585 release gates remain NOT_RUN; production remains NO-GO.

## P629 — Bar Admin and Bar POS lifecycle hardening

**Delivered:** Centralised KOT preparation state policy in `apps/api/src/services/barKotLifecycle.ts`; same-state retry after a committed transition now returns `unchanged: true` rather than a false transition conflict; skipped/backward transitions remain rejected; cancellation remains routed through manager-authorised ticket void so inventory/cost disposition is coupled; and new KOT status transitions recheck outlet operational access under the organisation-scoped KOT row lock. Added unit-test source and static verifier. No migration was required.

**Still open / carry forward:**
1. Run the new KOT lifecycle Vitest suite and authenticated API-to-PostgreSQL tests; test committed response-loss retry, role denial, disabled outlet denial, foreign organisation KOT IDs and concurrent transitions.
2. Run browser E2E for table open → order → KOT station routing → preparation status → serve → split/partial settlement → receipt → table close, including failure and retry.
3. Test concurrent table transfer/merge/close, concurrent KOT status requests and station reconfiguration against PostgreSQL.
4. Verify split/merge bill ownership, multi-station ticket routing, KOT reprint audit and approval separation with real database fixtures.
5. Complete physical KDS/printer routing, printer failure/reprint, kitchen/bar station networking and operator acceptance.
6. Complete bar stock/open-bottle valuation, wastage/refund/void tax and GL reconciliation in later waves; maintain legal/excise gates.

**Evidence boundary:** P629 source and static assertions do not prove runtime database concurrency, browser behavior or hardware output. BAR-001 through BAR-003 remain `PARTIAL_FLOW`. P585 release gates remain `NOT_RUN`; production remains NO-GO.


## P630 — Shared catalogue, pricing and promotions

**Delivered:** Migration 292 adds tenant/outlet-scoped promotion rules and audit events. Promotion APIs validate tenant-owned outlets/products/categories, use case-insensitive per-tenant codes, require permissions and reasons for lifecycle changes, and support scheduled/channel/product/category/minimum-spend/discount-cap/redemption-cap preview. A dedicated Promotions UI supports draft creation and governed activation/pause/archive. Promotion arithmetic uses integer minor units; percentage values are basis points. Outlet price creation now supports future effective dates, locks the existing open-ended price row and rejects a conflicting later schedule.

**Still open / carry forward:**
1. Run migration 292 on an empty PostgreSQL database and upgrade from P629; verify rerun/checksum, constraints, FK behavior and rollback.
2. Run authenticated promotion CRUD/preview API-to-PostgreSQL tests for tenant isolation, foreign outlet/product/category IDs, case-insensitive duplicates, status audit, timezone/day boundaries, max redemptions and schedule edges.
3. Test concurrent price scheduling and concurrent promotion previews/redemptions; no atomic redemption reservation exists yet.
4. Integrate promotion redemption with retail and bar checkout only after idempotent reservation, rollback, refund/reversal, tax snapshot and GL behavior are designed and tested. Preview is explicitly non-redeeming and does not alter checkout.
5. Add customer-specific eligibility, customer segments, per-customer limits, stacking/priority, coupon usage, campaign budgets and approval thresholds.
6. Complete browser CRUD/preview E2E, responsive/accessibility, semantic typecheck, production build and business-owner UAT.
7. Complete recipe cost roll-up, ingredient consumption and product/channel tax jurisdiction acceptance in P631/P635.

**Evidence boundary:** P630 static assertions and unit-test source do not prove Vitest, PostgreSQL or browser runtime. CAT-001 through CAT-005 remain PARTIAL_FLOW. P585 release gates remain NOT_RUN; production remains NO-GO.


## P631 — Inventory ledger, FEFO, FIFO costing and COGS evidence

Implemented in source: milli-unit quantity primitives; deterministic FEFO allocation helper; three-decimal validation for batch consume/restore; FIFO cost aggregate rounding with deterministic detail-cent balancing; cost-event movement identity; inventory COGS evidence endpoint explicitly distinguished from GL posting; migration 293 indexes and view.

Still open: execute migration 293 on empty and upgraded PostgreSQL; prove stock balance equals opening snapshot plus signed ledger movements across all movement types; concurrent FEFO consumption/transfer/return tests; expired and recalled batch handling; recipe-driven ingredient depletion; peg/open-bottle cost allocation; fully costed sale/COGS reversals; reconcile inventory valuation to GL; execute browser/API/database suites and finance UAT. Do not mark INV-001..INV-004 complete.

## P632 — Procurement, supplier payments and accounts payable

**Delivered in source:** migration 294 adds tenant-scoped supplier payment headers, invoice allocations and payment audit evidence. Procurement APIs now support idempotent payment draft creation, maker-checker approval, controlled internal subledger posting, later application of posted unallocated advances, and supplier-level AP ageing with current, 1–30, 31–60, 61–90, 90+ and disputed buckets. The Procurement workspace exposes payment registration, approval/post actions, advance allocation and ageing. Posting explicitly does not dispatch a bank/payment provider and does not post a GL journal.

**Still open / carry forward:**
1. Run migration 294 on an empty PostgreSQL database and upgrade from P631; test rerun/checksum, FK/unique constraints, rollback and concurrent migrations.
2. Execute authenticated PostgreSQL tests for payment creation idempotency, maker-checker, cross-tenant supplier/invoice/outlet IDs, duplicate invoice allocation, concurrent invoice overpayment, payment posting replay, partial/full settlement and advance allocation races.
3. Verify AP ageing against independent invoice/payment fixtures, including null due dates using supplier terms, timezone/as-of boundaries, disputed balances, partial payments and advances.
4. Implement supplier debit/credit notes, supplier return credit-note linkage, credit application and supplier statement reconciliation; do not infer a credit note from a physical return.
5. Implement GL journal posting for AP invoice recognition, payment settlement, advances, credits, tax and bank/cash clearing in P634, with balanced entries, reversal and period-close controls.
6. Add configured supplier invoice attachment/document retention, GST/tax validation and duplicate detection using supplier + normalized invoice number + date/amount; current unique invoice number remains organisation-wide.
7. Complete purchase requisition and PO approval matrix/thresholds, partial/over receipt, rejected goods, supplier price history and procurement budget controls where required.
8. Complete browser E2E for supplier → PO → approval → GRN/batch → invoice → 3-way match → payment approval → post → advance allocation → AP ageing.
9. Run semantic TypeScript typecheck, production build, Vitest, PostgreSQL and Playwright suites on a provisioned runner; retain actual logs.

**Evidence boundary:** P632 static checks and test sources do not prove PostgreSQL runtime, authenticated browser flows, banking dispatch, tax compliance or GL posting. PRC-001 through PRC-003 remain `PARTIAL_FLOW`; P585 release gates remain `NOT_RUN`; production remains NO-GO.

## P633 — Payment orchestration, tender allocation and settlement import integrity

**Delivered in source:** migration 295 adds organisation-scoped tender idempotency keys/request fingerprints and settlement import fingerprints. Tender registration locks its retail sale/bar ticket before computing remaining balance, caps allocations at source grand total, rejects provider reference partial pairs, prevents non-cash `CONFIRMED` registration outside settlement matching, and returns exact idempotent replays while rejecting changed payload reuse. Settlement import now validates transaction item gross/fees against the header and makes exact provider/reference imports idempotent while rejecting changed payload replays. Provider identifiers are normalized to lowercase.

**Still open / carry forward:**
1. Execute migration 295 on clean and upgraded PostgreSQL; verify checksum/rerun/rollback, immutable trigger and unique index.
2. Prove concurrent tender allocation never exceeds sale/ticket grand total; test same-key replay, changed payload conflict, duplicate provider transaction and cross-tenant/outlet IDs.
3. Confirm treatment of disputed/chargebacked/refunded tender balances and partial refund interaction with remaining due.
4. Test settlement gross/fee/net and item total cent-boundaries, duplicate transaction IDs, partial capture, multiple captures, currency and fee treatment.
5. Complete provider-specific webhook event ordering, retry worker, dead-letter/review queue, signature rotation, sandbox and PostgreSQL replay tests.
6. Provider capture/refund/reversal dispatch remains disabled until provider certification, idempotency, timeout/unknown-outcome recovery and explicit operational activation are accepted.
7. Implement payment/refund/fee/chargeback/bank-clearing GL journals, reversals and period-close integration in P634.
8. Complete authenticated browser E2E for retail/bar partial tender, provider settlement, bank reconciliation, refund and chargeback flows.
9. Run Vitest, PostgreSQL migration/integration, Playwright, semantic typecheck, production build and Finance/Operations UAT; retain logs.

**Evidence boundary:** P633 static checks and policy test source do not prove runtime PostgreSQL, browser, provider sandbox, bank transfer or GL behavior. PAY-001..PAY-004 remain PARTIAL_FLOW; P585 release gates remain NOT_RUN; production remains NO-GO.

## P634 — General ledger, financial statements and controlled period close

**Delivered in source:** P634 adds minor-unit and idempotent manual journal posting, journal register/detail/account activity APIs, posting-time database balance and postable-account checks, accounting-period overlap prevention, and independent maker-checker period close. A passing close check now creates a `PENDING` request; it does not close the period. Approval by a different authorized user rechecks latest close-check identity, journal count/debit/credit, unresolved payment/cost exceptions, reconciliation run identities, required reconciliation-run presence, zero warning/blocker counts and evidence hash. Request/review events are append-only. The period-close UI now displays the approval queue.

**Still open / carry forward:**
1. Execute migration 296 on empty and upgraded PostgreSQL; verify rerun/checksum, trigger behavior, period overlap races, FK behavior and rollback.
2. Execute authenticated API/PostgreSQL tests for journal idempotency, changed-payload conflicts, concurrent duplicate requests, cross-tenant account/outlet/period/journal IDs, account deactivation and closed-period boundaries.
3. Execute close workflow tests proving a passing check leaves the period OPEN, requestor self-approval is denied, reviewer authorization is enforced, journal/reconciliation/evidence drift blocks approval, rejection leaves period OPEN and only independent approval closes it.
4. Reconcile trial balance, P&L, balance sheet and cash/bank movement against independently calculated real PostgreSQL fixtures, including opening balances, period boundaries, reversals and zero-activity accounts.
5. Complete source-to-GL posting for retail/bar sales, tax snapshots, tender/cash, provider clearing, settlement fees, refunds, chargebacks, AP invoices/payments/advances/credits, inventory valuation and COGS. Every event needs balanced idempotent journals and source reconciliation.
6. Implement/verify subledger-to-GL control accounts and reconciliation for supplier AP, inventory, tax, payment clearing and cash/bank. Do not treat operational subledger balances as posted GL evidence.
7. Add journal UI workflows (manual entry, preview, approval if required, search, drilldown and exports) and full browser journeys. Current P634 adds APIs and period-close approval UI; it does not claim a complete manual journal screen.
8. Run Vitest, semantic typecheck, production build, PostgreSQL integration, Playwright and Finance/Accountant UAT on a provisioned runner.
9. Confirm accounting policies, GST/excise treatment, statutory reports, retained earnings and financial-year close with qualified Finance/Tax reviewers before production use.

**Evidence boundary:** P634 static checks and policy test sources do not prove database execution, financial statement accuracy, full source-to-GL completeness, browser/API/DB E2E or accountant approval. FIN-001..FIN-003 remain `PARTIAL_FLOW`; PRC-003 and PAY-003/PAY-004 remain partial; P585 gates remain `NOT_RUN`; production remains NO-GO.


## P635 — Tax, excise, licensing and statutory evidence

**Status:** Source implementation delivered; runtime and legal acceptance open.

- Added append-only invoice evidence for completed retail sales and paid bar tickets, tied to the exact source line tax snapshots and organisation/outlet.
- Added invoice-number/source uniqueness and deterministic evidence hashes.
- Added regulatory export run metadata; actual jurisdiction-specific export rendering, authority submission and acknowledgement are not implemented.
- Existing tax rule pack, product profile, price approval, immutable tax quote, excise rule pack, licence conditions and dry-day controls were retained. No rates were seeded or legal approval inferred.

### Open P635 acceptance actions
1. Run migration 297 and API integration tests on disposable PostgreSQL.
2. Execute cross-tenant/outlet and concurrent duplicate invoice tests.
3. Run authenticated browser E2E and verify invoice evidence read/create permission boundaries.
4. Complete statutory invoice/credit-note format, e-invoice applicability, export and authority submission workflows per jurisdiction.
5. Obtain tax/excise counsel and finance approval for each enabled jurisdiction; confirm licence authenticity and expiry monitoring.
6. Reconcile tax invoice evidence and tax totals to GL/subledgers before production.

P585 production gates remain 13/13 NOT_RUN; production remains NO-GO.


## P636 — Reports, dashboards, exports and scheduled analytics

**Status:** Source implementation delivered; runtime and finance/operations acceptance open.

- Added server-side governed execution for Sales Overview, Sales Trend, Top Products, Inventory Movements and Finance P&L.
- Added tenant/outlet-scoped ad-hoc and saved-report execution; saved reports must be ACTIVE and organisation-owned.
- Replaced client-supplied report-row evidence with server-generated source query results, deterministic SHA-256 evidence and run summaries.
- Expanded Reports workspace with inventory movement and posted-journal P&L panels and governed CSV export.
- Existing schedules remain stored configuration only; no scheduler or delivery worker was activated.

**Still open / carry forward:**
1. Execute API integration tests against PostgreSQL for all report codes, tenant isolation, outlet ownership, paused/archived saved reports, empty ranges, concurrency and evidence immutability.
2. Verify report query plans, date bounds, indexes, timezone/day-boundary semantics and performance with realistic multi-outlet datasets.
3. Reconcile Sales Overview/Trend and Top Products against independently calculated source fixtures; reconcile Finance P&L to trial balance and complete source-to-GL posting.
4. Add margin, wastage, staff/shift, procurement, tax, excise, supplier AP, payment clearing, settlement and partner KPI reports with approved definitions.
5. Implement actual scheduled execution worker, timezone/DST handling, retries, idempotent delivery, recipient permissions, delivery logs, retention and failure monitoring. Do not represent schedule metadata as an active scheduler.
6. Implement XLSX/PDF rendering and large export streaming with row/size caps, signed download links, retention and audit.
7. Add drill-down from every KPI to authorised source transactions and ledger evidence.
8. Execute authenticated Playwright E2E and API/PostgreSQL tests; run semantic typecheck, production build and Finance/Operations UAT.
9. Confirm report retention, privacy, statutory and financial review requirements with accountable owners.

**Evidence boundary:** P636 static checks and test sources do not prove runtime SQL, financial reconciliation, browser E2E, scheduler operation, report delivery or statutory acceptance. RPT-001/RPT-002 remain `PARTIAL_FLOW`; P585 release gates remain `NOT_RUN`; production remains NO-GO.

## P637 — Dedicated Brand Portal

**Status:** Source implementation delivered; runtime/database/browser and Brand/Legal/Finance acceptance remain open. All pre-P637 entries above are carried forward unchanged.

| ID | Open gap / acceptance action | Priority | Closure evidence required |
|---|---|---|---|
| BRD-637-01 | Execute migration 298 on clean PostgreSQL and upgrade from P636; verify schema, FK, unique constraints and append-only triggers | Critical | PostgreSQL migration logs and DB assertions |
| BRD-637-02 | Authenticated API integration for brand profile, asset, campaign, review, eligible outlet and claims endpoints | High | Passing API tests with real PostgreSQL and auth identities |
| BRD-637-03 | Cross-tenant/outlet IDOR and role matrix across BRAND_ADMIN, BRAND_ANALYST, retailer, bar and platform admin | Critical | Negative/positive runtime security tests |
| BRD-637-04 | Campaign target eligibility and concurrent target/campaign mutation tests | High | PostgreSQL concurrency and ownership tests |
| BRD-637-05 | Platform campaign approval, legal reference enforcement and activation race/revocation semantics | Critical | Approved legal workflow and integration tests |
| BRD-637-06 | Claim duplicate concurrency, evidence integrity, retention, fraud checks and review audit | High | Runtime tests, security review and approved evidence-retention policy |
| BRD-637-07 | Claim approval is evidence-only; future financial benefit settlement requires separately approved AP/GL workflow | Critical | Finance-approved settlement design and end-to-end reconciliation before any payout |
| BRD-637-08 | Brand asset binary upload, malware scanning, content validation, access control, CDN and lifecycle retention | Medium | Secure storage integration and upload security tests |
| BRD-637-09 | Brand profile authenticity/KYC verification process and evidence requirements | High | Brand operations/legal procedure and verified profile review evidence |
| BRD-637-10 | Privacy-safe campaign/partner analytics and outlet consent/visibility rules | Medium | Approved metric definitions, privacy review and tests |
| BRD-637-11 | Brand portal browser E2E, accessibility, responsive/mobile and error/retry acceptance | High | Passing Playwright and accessibility reports on supported browsers |
| BRD-637-12 | Semantic TypeScript checks, production build and dependency/security scan | Critical | Successful reproducible CI logs |
| BRD-637-13 | Brand, retailer/bar, Legal/Compliance and Finance UAT; operational support and audit retention sign-off | Critical | Signed acceptance records |

**Evidence boundary:** P637 policy/static checks and test source do not prove live PostgreSQL, API/DB/browser E2E, brand verification, campaign legal approval or settlement correctness. Claims are not payables and no payouts are activated. P585 production gates remain 13/13 NOT_RUN; production remains NO-GO.

## P638 — Distributor Portal and Trade Partner App

**Status:** Source implementation delivered; runtime/database/browser, distributor verification, territory, commercial and operational acceptance remain open. All pre-P638 unresolved items above remain open and unchanged.

| ID | Open gap / acceptance action | Priority | Closure evidence required |
|---|---|---|---|
| DSR-638-01 | Execute migration 299 on clean PostgreSQL and P637 upgrade; verify constraints, indexes, JSON fields, rerun/checksum and rollback | Critical | PostgreSQL migration logs and schema assertions |
| DSR-638-02 | Authenticated API integration for profile, review, dashboard, assignments and orders | High | Passing API tests against PostgreSQL with real auth identities |
| DSR-638-03 | Full cross-tenant/distributor/outlet IDOR and role matrix including distributor admin, sales rep, retailer/bar, platform admin and suspended org | Critical | Negative/positive authenticated security tests |
| DSR-638-04 | Territory hierarchy, geospatial coverage, overlap rules, effective dates and delegated sales-rep territory scope | High | Approved territory model, database constraints and runtime tests |
| DSR-638-05 | Distributor KYC, GSTIN/licence/authorisation evidence, authenticity checks and renewal/expiry process | Critical | Legal/compliance-approved evidence policy and verified records |
| DSR-638-06 | Profile review maker-checker, revocation, stale profile edits and concurrent review/update semantics | High | PostgreSQL concurrency tests and immutable review history |
| DSR-638-07 | Outlet assignment lifecycle: transfer, suspension, termination, overlap prevention and historical ownership | High | Approved operational workflow and audited DB tests |
| DSR-638-08 | Product availability, stock visibility, allocation/reservation and price-list effective dates per territory/outlet | High | Inventory/commercial rules and concurrency tests; do not infer stock from catalogue alone |
| DSR-638-09 | Complete distributor order workflow: edit/cancel rules, picking, partial fulfilment, backorders, split shipments and carrier integration | High | API/DB/browser E2E and operational acceptance |
| DSR-638-10 | Delivery POD, quantity variance, shortage/damage disputes, returns and claim evidence with immutable lifecycle | High | Approved dispute/returns policy and integration tests |
| DSR-638-11 | GRN/inventory receiving and supplier AP/credit-note/settlement integration; keep separate maker-checker and GL controls | Critical | Finance-approved source-to-subledger-to-GL design and reconciliation before posting activation |
| DSR-638-12 | Distributor browser E2E, accessibility, mobile/responsive, semantic typecheck, build and dependency/security scan | Critical | Reproducible CI logs and supported-device/browser reports |
| DSR-638-13 | Distributor, retailer/bar, platform operations, Legal/Compliance and Finance UAT; SLA, audit retention and support procedures | Critical | Signed acceptance and operating procedures |

**Evidence boundary:** P638 static checks and test sources do not prove PostgreSQL execution, authenticated API/DB isolation, browser E2E, distributor KYC, territory eligibility, delivery/returns, inventory receiving, AP/GL or legal acceptance. Dispatch remains evidence-only. P585 production gates remain 13/13 `NOT_RUN`; production remains NO-GO.

## P639 — CRM, loyalty and consumer experience

**Status:** Source implementation delivered; points expiry/tier lifecycle, full privacy operations, retail+bar sale/refund integration, consumer UX and runtime/business/legal acceptance remain open. All P513–P638 unresolved gaps above remain open and unchanged.

| ID | Open gap / acceptance action | Priority | Closure evidence required |
|---|---|---|---|
| CRM-639-01 | Execute migration 300 on clean PostgreSQL and P638 upgrade; verify FK/index/trigger behaviour and rerun/checksum safety | Critical | PostgreSQL clean/upgrade logs and schema assertions |
| CRM-639-02 | Authenticated customer API integration, full validation and error/retry states | High | Passing API tests against PostgreSQL with real identities |
| CRM-639-03 | Cross-tenant/customer/sale IDOR, outlet boundaries and role matrix | Critical | Positive/negative authenticated security tests |
| CRM-639-04 | Complete customer profile lifecycle, deduplication/merge, phone/email verification and self-service identity | High | Approved identity policy and browser/API/DB tests |
| CRM-639-05 | Consent proof, policy version history, source authenticity, preference centre and purpose enforcement at every communication route | Critical | Privacy/legal-approved consent model and provider dispatch tests |
| CRM-639-06 | Points expiry allocation, FIFO/FEFO lot accounting, scheduled expiry, reversal and liability reconciliation | Critical | Finance-approved points accounting model and concurrency/reconciliation tests |
| CRM-639-07 | Membership tiers, qualification windows, downgrade/upgrade, benefits and effective-date rules | Medium | Approved tier rules and end-to-end tests |
| CRM-639-08 | Integrate earn/reversal across all retail, bar, refund, void, partial refund and offline-authorised transaction paths | Critical | Source transaction-to-loyalty reconciliation and duplicate/retry tests |
| CRM-639-09 | Loyalty redemption at checkout, discount/tax treatment, caps, approval and refund allocation | Critical | Approved commercial/tax/finance rules and E2E tests |
| CRM-639-10 | Customer segments need full criteria DSL, preview counts, saved membership snapshots, privacy minimisation and re-evaluation | High | Segment test suite, query limits and privacy review |
| CRM-639-11 | Campaign orchestration, opt-in recipient filtering, provider delivery, retries, unsubscribe and delivery evidence | High | Provider sandbox certification and consent-negative tests |
| CRM-639-12 | Execute privacy access/export, rectification, erasure/anonymisation, restriction, legal hold and retention workflows | Critical | DPO/legal-approved retention matrix and auditable completion evidence |
| CRM-639-13 | Customer support cases, ownership, SLA, communication history and least-privilege support access | Medium | Support workflow UAT and access review |
| CRM-639-14 | Consumer discovery frontend, age/eligibility controls where lawful, accessibility and jurisdiction-specific publication governance; keep all alcohol purchase/order/booking flows disabled until approved | Critical | Jurisdiction-specific legal sign-off, platform release approval and browser/API/DB E2E |
| CRM-639-15 | Runtime PostgreSQL/API/browser E2E, semantic typecheck/build, security/dependency scan, CRM/Finance/Legal/DPO UAT | Critical | Reproducible CI evidence and signed acceptance |

**Evidence boundary:** Source code, static checks and authored tests do not prove PostgreSQL execution, authenticated API/database isolation, loyalty accounting, privacy completion, consumer legal approval or production readiness. Consumer discovery remains feature-flagged off by default. P585 release gates remain 13/13 `NOT_RUN`; production remains NO-GO.

## P640 — Offline-first retail/bar sync and recovery

**Status:** Source implementation delivered; IndexedDB queue, batch intake, durable conflict evidence and sequence recovery foundations added. PostgreSQL, authenticated API, multi-device concurrency, browser/device restart and outlet UAT remain open. All P513–P639 unresolved gaps above remain open and unchanged.

| ID | Open gap / acceptance action | Priority | Closure evidence required |
|---|---|---|---|
| OFF-640-01 | Execute migration 301 on clean PostgreSQL and P639 upgrade; verify FK, index, cursor and conflict evidence constraints | Critical | Clean/upgrade PostgreSQL logs and schema assertions |
| OFF-640-02 | Authenticated sync API tests for device enrollment, revocation, batch intake, replay and cross-tenant IDOR | Critical | API/DB tests with real tenant, outlet and device identities |
| OFF-640-03 | Multi-device sequence allocation, concurrent batch arrival, out-of-order delivery and gap closure | Critical | PostgreSQL concurrency tests and deterministic cursor assertions |
| OFF-640-04 | IndexedDB browser tests for quota errors, private browsing, schema upgrade, crash/restart and storage eviction | High | Supported-browser automated tests and recovery evidence |
| OFF-640-05 | Add explicit authenticated client upload/acknowledgement adapter and bounded retry/backoff with network interruption recovery | High | API/browser E2E with retry and replay fault injection |
| OFF-640-06 | Conflict investigation workflow, maker-checker resolution, immutable resolution audit and retention | Critical | Approved operational policy and PostgreSQL concurrency tests |
| OFF-640-07 | Sequence cursor repair/re-enrolment and device replacement procedure without event loss | High | Tested device recovery runbooks and audit evidence |
| OFF-640-08 | Payload schema evolution, compatibility matrix and safe client upgrade/migration strategy | High | Version compatibility tests across supported releases |
| OFF-640-09 | Device trust, secure local data protection, key lifecycle and remote wipe/expiry | Critical | Threat model, platform security review and device acceptance |
| OFF-640-10 | Operational telemetry, queue age alerts, dead-letter handling and support diagnostics | Medium | Monitoring dashboards, alert tests and support runbooks |
| OFF-640-11 | Reconcile offline events with live price, tax, licence, stock, shift and outlet state before any separately authorised posting | Critical | Business/Legal/Finance-approved authoritative validation and source reconciliation |
| OFF-640-12 | Offline financial posting, payment settlement and alcohol inventory posting remain disabled until separate legal, finance and security approval | Critical | Explicit approval records, controlled release gates and end-to-end reconciliation |
| OFF-640-13 | Execute full semantic typecheck/build, API/PostgreSQL tests, Playwright E2E, accessibility and multi-device outlet UAT | Critical | Reproducible CI logs and signed bar/retail operations acceptance |

**Evidence boundary:** P640 static checks and authored tests do not prove live PostgreSQL, authenticated API, real browser IndexedDB durability, hardware/device security, network-fault recovery or outlet UAT. Offline sale/stock events remain subject to review and separately approved posting gates. P585 production gates remain 13/13 `NOT_RUN`; production remains NO-GO.

## P641 — POS device security, fleet operations and remote management

**Status:** Source implementation delivered; device-native and runtime acceptance remain open. P641 adds organisation-scoped fleet inventory, trusted-device outlet binding, limited operational command queue and append-only audit evidence. Do not represent queued commands as executed. No remote wipe, payment, sale, inventory or financial posting command is available.

| ID | Open gap / acceptance action | Priority | Closure evidence required |
|---|---|---|---|
| DEV-641-01 | Execute migration 302 on clean PostgreSQL and P640 upgrade; verify FKs, partial unique binding index and append-only trigger | Critical | Clean/upgrade DB logs and schema assertions |
| DEV-641-02 | Authenticated API tests for fleet listing, outlet binding, command queue and acknowledgement across two organisations | Critical | PostgreSQL-backed tenant/outlet IDOR tests |
| DEV-641-03 | Device-native authenticated command polling and signed acknowledgement; current acknowledgement is an authenticated administrative action only | Critical | Device protocol, key proof, nonce/replay tests and hardware acceptance |
| DEV-641-04 | Secure local data storage, platform keystore/secure enclave integration and key rotation/recovery | Critical | iOS/Android/Windows/macOS threat model and independent security review |
| DEV-641-05 | Remote session lock must invalidate local access and revoke/refresh server sessions safely | Critical | End-to-end session invalidation tests and recovery procedure |
| DEV-641-06 | Device replacement, lost/stolen device workflow, credential revocation and reassignment without event loss | Critical | Approved runbook and adversarial tests |
| DEV-641-07 | Fleet health freshness, heartbeat timeout, offline/unknown state, alert thresholds and queue age monitoring | High | Monitoring/alert tests and operational SLOs |
| DEV-641-08 | Command retry, delivery receipt, idempotent execution, cancellation and dead-letter handling | High | Device simulator tests under network interruption/replay |
| DEV-641-09 | Platform MDM integration, remote configuration policy and app version enforcement | Medium | MDM vendor sandbox and signed configuration policy |
| DEV-641-10 | Outlet binding role matrix, maker-checker for high-risk reassignment and transfer approval | High | RBAC/SoD tests and operational approval policy |
| DEV-641-11 | Audit retention, export, tamper evidence and security alert integration | High | Retention schedule, audit verification and security monitoring tests |
| DEV-641-12 | Device-side implementation for FORCE_SYNC, CONFIG_REFRESH and LOCK_SESSION; API queue alone does not execute commands | Critical | Signed device execution evidence and failure recovery tests |
| DEV-641-13 | Full typecheck/build, API/PostgreSQL integration, Playwright, accessibility, penetration review and retail/bar fleet UAT | Critical | Reproducible CI logs and signed security/operations acceptance |

**Evidence boundary:** P641 static checks and authored tests do not prove PostgreSQL execution, authenticated multi-tenant integration, device-native command delivery/execution, secure local storage, platform key protection, MDM or production acceptance. P585 release gates remain 13/13 `NOT_RUN`; production remains NO-GO.

## P642 — Integrated product E2E closure and release-candidate evidence

**Status:** Integrated acceptance contract and fail-closed evidence register delivered. This phase consolidates required journeys; it does not claim the journeys have passed runtime acceptance. P513–P641 gaps above remain open unless individually closed by separately retained evidence.

| ID | Open gap / acceptance action | Priority | Closure evidence required |
|---|---|---|---|
| E2E-642-01 | Execute all 18 integrated scenarios against a provisioned, isolated environment; retain build, environment, DB, actor, trace and reviewer metadata | Critical | Reproducible run IDs and independently reviewable scenario evidence |
| E2E-642-02 | PostgreSQL clean install and cumulative P641 upgrade; validate every migration, trigger, FK, index, seed and rollback/forward recovery | Critical | Clean/upgrade schema diff, checksums, migration logs and recovery drill |
| E2E-642-03 | Full authenticated tenant/outlet/role/IDOR matrix across web, API, exports, reports, jobs and nested resources | Critical | Two-tenant/multi-outlet PostgreSQL fixtures, negative tests and independent security sign-off |
| E2E-642-04 | Retail checkout, shift, receipt, refund, partial refund, stock/tax reversal and tender reconciliation as one browser-to-DB journey | Critical | Playwright traces, API logs, DB assertions and Finance/retail UAT |
| E2E-642-05 | Bar table/tab/KOT/split settlement/refund/shift and inventory depletion under concurrent requests | Critical | Concurrent API/browser/DB execution and physical KDS/printer acceptance |
| E2E-642-06 | Inventory, procurement, GRN, AP, supplier credit, COGS and GL source-to-journal reconciliation | Critical | PostgreSQL ledger/subledger reconciliation and Finance Controller approval |
| E2E-642-07 | Distributor, Trade Partner and Brand workflows including territory, fulfilment, claims, campaign legal review and dispute lifecycle | High | Authenticated cross-tenant E2E, signed commercial/legal UAT and immutable evidence |
| E2E-642-08 | CRM consent, loyalty earn/redeem/expiry/refund reversal and privacy export/erasure lifecycle | Critical | Consent-negative tests, points liability reconciliation and DPO/legal acceptance |
| E2E-642-09 | Offline queue restart/reconnect/replay/gap repair and device-native command delivery with secure key lifecycle | Critical | Device/browser fault-injection, signed device acknowledgements and no-duplicate posting evidence |
| E2E-642-10 | Payment provider sandbox certification, webhook replay, refunds, chargebacks, settlement and reconciliation | Critical | Provider certification and statement-to-ledger reconciliation |
| E2E-642-11 | Jurisdiction-specific GST/excise/licensing/statutory invoice/report legal review | Critical | Current official rule packs and signed Legal/CA/tax-owner acceptance |
| E2E-642-12 | SaaS subscription billing, tenant lifecycle, support access, monitoring, backup restore, failover, performance, accessibility, rollback and pilot readiness | Critical | Production-like operational drills, independent reports and signed support/pilot approval |

**P642 evidence boundary:** 18/18 integrated scenarios remain `NOT_RUN`; test source and static checks do not establish live DB/API/browser acceptance. P585 mandatory gates remain 13/13 `NOT_RUN`; release candidate remains `HOLD`; production remains `NO_GO`. Live payments, outbound provider dispatch, offline alcohol financial posting and AI remain disabled.


## P643 — Full local demo dataset and role-wise test pack

**Status:** Seeder, startup/manual controls, reset registry and 13 role guides delivered. Runtime migration, seed, login and reset remain NOT_RUN until executed on the user's Docker/PostgreSQL environment. Demo data is representative, not a copy of every row/table or a substitute for legal/finance approval.

| ID | Open gap / acceptance action | Priority | Closure evidence required |
|---|---|---|---|
| DEMO-643-01 | Execute migration 303 and seed on a clean Docker PostgreSQL database; verify fixture counts, constraints and repeat-run behaviour | Critical | Clean-install logs, DB assertions and repeat-run comparison |
| DEMO-643-02 | Verify all 13 role accounts can authenticate and receive correct role membership/outlet access | Critical | Authenticated login/API matrix for every role |
| DEMO-643-03 | Confirm all intended UI workspaces load with seeded records and all seeded sample IDs resolve correctly | High | Browser screenshots/traces and API/DB assertions |
| DEMO-643-04 | Verify reset deletes all registered fixtures in FK order, revokes sessions, disables users and preserves unrelated tenant data | Critical | Before/after DB inventory, unrelated-tenant sentinel and rollback test |
| DEMO-643-05 | Verify reset behaviour when application-created records reference seeded rows; ensure safe rollback and operator guidance | High | FK failure/recovery test and no partial deletion evidence |
| DEMO-643-06 | Validate role/outlet assignment matrix against current permission middleware, navigation and API route permissions | Critical | Role-by-role positive/negative authenticated API and browser tests |
| DEMO-643-07 | Validate seeded pending legal/partner/device states do not bypass alcohol licensing, campaign approval, KYC or device trust controls | Critical | Negative-path legal/compliance and device security tests |
| DEMO-643-08 | Complete additional fixtures for all remaining workspaces (recipes, tax snapshots, returns, supplier AP, GL, reconciliation, statutory reports, subscription billing, support and privacy) only through valid governed workflows | High | Domain-owner-approved fixture design and DB/API assertions |
| DEMO-643-09 | Confirm seed fixtures remain fictional, non-statutory and do not trigger provider dispatch, live payment, consumer purchase or offline financial posting | Critical | Feature-flag inspection and outbound-network/provider sandbox evidence |
| DEMO-643-10 | Validate generated `.demo-credentials.txt` permissions, ignore rules, password rotation and cleanup on macOS | High | macOS file-mode/secret-handling test and Git status evidence |
| DEMO-643-11 | Validate seeder/reset on Windows PowerShell and Linux Compose, in addition to macOS | Medium | Platform-specific startup/seed/reset logs |
| DEMO-643-12 | Execute every role-specific test case, record pass/fail/blocked with evidence and create defects for failures | Critical | Completed 13 role guides, defect links and reviewer sign-off |

**Evidence boundary:** P643 static checks do not prove migration execution, seed correctness against a live database, role authentication, page visibility, FK-safe reset, or role-specific workflows. The dataset intentionally does not populate every application table. P585 production gates remain 13/13 `NOT_RUN`; production remains NO-GO.
