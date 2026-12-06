# P634 — General Ledger, Subledgers, Financial Statements and Period Close

**Version:** `0.634.0-dev`  
**Baseline:** P513–P633 cumulative `0.633.0-dev`  
**Migration:** `296_p634_gl_period_close_governance.sql`

## Scope delivered in source

1. Manual GL journal posting now requires an organisation-scoped `Idempotency-Key`; exact retries return the original journal and changed payload reuse returns a conflict.
2. Manual journal amounts are converted to integer minor units before balance validation. Fractional cents, one-sided lines, unbalanced journals and non-postable/inactive accounts are rejected.
3. Manual journal posting checks the effective accounting period and verifies outlet ownership. Journals are created as drafts and transition to posted within the same transaction.
4. Added tenant-scoped journal register, journal detail and account activity endpoints. Existing trial balance, P&L, balance sheet, cash/bank movement and inventory valuation/COGS evidence endpoints are retained.
5. Database posting-time validation requires at least two lines, non-zero balanced debit/credit totals and active/postable accounts. Closed/locked period dates are rejected.
6. Accounting periods cannot overlap within one organisation. CLOSED/LOCKED periods cannot be reopened by direct status update; a separately designed, audited reopen workflow is not part of P634.
7. Period-close checks no longer close the period. A passing check creates an immutable-evidence close request in `PENDING` state.
8. A different user with `finance:period:close` must approve. Approval rechecks the latest close check, journal count/debit/credit snapshot, unresolved payment/cost exceptions, reconciliation run identities, required reconciliation-run presence, zero warning/blocker counts and evidence hash. Stale evidence marks the request `STALE`; rejection does not close the period.
9. Close requests and append-only events record request, approval, rejection and stale outcomes. The UI distinguishes running checks from independent approval and displays the approval queue.
10. Added pure policy tests and a static P634 verifier.

## Important boundaries

- This phase does not claim every business event is automatically posted to GL. Sales, refunds, provider fees, chargebacks, AP, tax and inventory source-to-GL completeness remain partial and must be wired and reconciled in later work.
- Existing statements are source-level implementations. No live PostgreSQL statement fixture acceptance was run in this environment.
- Existing operational subledgers remain distinct from the general ledger until their journal posting/reconciliation journeys are proven.
- A close request is not a close. A period remains `OPEN` until a distinct authorized reviewer approves fresh evidence.
- No exception is automatically resolved or waived. Waivers retain their existing separate maker-checker workflow.
- No production approval, legal/tax approval, accountant sign-off or P585 gate is implied.

## Key source files

- `apps/api/src/routes/finance.ts`
- `apps/api/src/routes/financeAutomation.ts`
- `apps/api/src/services/p634AccountingPolicy.ts`
- `apps/api/src/services/p634AccountingPolicy.test.ts`
- `apps/web/src/components/PeriodCloseWorkspace.tsx`
- `apps/web/src/components/FinanceAutomationWorkspace.tsx`
- `apps/api/src/db/296_p634_gl_period_close_governance.sql`
- `scripts/verify-p634-general-ledger.mjs`
