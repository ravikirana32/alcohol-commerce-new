# P609 — Finance Reconciliation Dashboard and Exception Governance

## Implemented
- Consolidated latest-run dashboard for P603 GL, P604 settlement, P605 inventory, P606 tax, P607 AP and P608 cash/bank reconciliation evidence.
- Organisation-scoped exception register built from stored findings.
- Maker-checker disposition request and decision workflow. Requester cannot decide their own request.
- Decision evidence is append-only. Request status can transition once from PENDING to APPROVED or REJECTED; all other request fields are immutable.
- SHA-256 fingerprint of the selected finding is captured with the request to bind review to the original evidence.
- Finance permission gates on dashboard, exception list and disposition actions.

## APIs
- GET `/api/v1/finance/reconciliation/dashboard` — `finance:view`
- GET `/api/v1/finance/reconciliation/exceptions?phase=P603&limit=100` — `finance:view`
- POST `/api/v1/finance/reconciliation/exceptions/dispositions` — `finance:manage`
- POST `/api/v1/finance/reconciliation/exceptions/dispositions/:requestId/decision` — `finance:manage`

## Safety
Disposition is governance evidence only. Approval/rejection does not change the original reconciliation finding, stock, tax, AP, cash, settlement, bank, or journal records. No journal adjustment, write-off or automated resolution is performed.

## Limitations
- The dashboard aggregates the latest 20 stored runs per phase; it does not execute runs.
- The exception list reads findings from stored runs and is bounded by the latest 20 runs per selected phase.
- Disposition is a review marker, not proof that the underlying exception was corrected.
- Period-close blocker integration, ownership/ageing SLA, exports, UI screens and automated refresh remain future work.
