# P629 — Bar Admin and Bar POS hardening

**Version:** `0.629.0-dev`  
**Baseline:** P513–P628 cumulative `0.628.0-dev`

## Scope reviewed

The baseline already contained substantial bar workflows: table sessions (open/hold/reopen/transfer/merge/close), bar tickets and partial settlement, KOT station routing, preparation status, reprints, manager-approved void/refund/adjustment requests, bottle reservations and peg-volume quarantine. P629 avoids duplicating these modules.

## Implemented

### KOT lifecycle and retry integrity
- Added `apps/api/src/services/barKotLifecycle.ts` as the single transition policy for `NEW → ACCEPTED → PREPARING → READY → SERVED`.
- A repeated request for the current state now returns success with `unchanged: true`. This makes a client retry safe when the original status update committed but its response was lost.
- Skipped and backward transitions remain rejected with `INVALID_KOT_TRANSITION`.
- Direct KOT cancellation remains rejected and must use the manager-authorised ticket void workflow, preserving the coupled inventory/cost disposition.
- The KOT status mutation rechecks `BAR_SERVICE` outlet operational access inside the same database transaction after locking the organisation-owned KOT row.
- Added unit tests for forward transitions, same-state replay, skipped/backward transitions and cancellation policy.

## Database

No migration was required. The existing KOT and table-session constraints, organisation/outlet foreign keys, row locks and audit events are reused.

## Existing workflows retained

No existing bar menu, ticket, table, payment, split/merge, KOT station, refund, approval, open-bottle or quarantine UI/API was removed. Live payment capture and provider dispatch remain gated.

## Known gaps carried forward

- Runtime PostgreSQL/API integration and concurrent table/KOT tests were not executed in this environment.
- Browser E2E for table open → order → KOT → served → split/partial settlement → close remains open.
- Physical KDS/printer routing and hardware failure/recovery require local acceptance.
- Bar inventory/open-bottle valuation, tax/excise and GL end-to-end reconciliation remain in P630–P642 scope.
- No legal/regulatory approval is implied by these code changes.
