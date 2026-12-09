# P638 Implementation — Distributor Portal and Trade Partner App

## Architecture
P638 extends the existing distributor and B2B trade foundations rather than duplicating them. It uses the existing `distributor_profiles`, `distributor_outlet_assignments`, `trade_relationships`, `trade_orders`, `trade_order_lines` and `trade_order_fulfilment_events` tables. Migration 299 adds profile metadata, assignment audit columns, immutable review evidence and distributor portal audit events.

## API
- `GET /api/v1/distributor-portal/profile`
- `PUT /api/v1/distributor-portal/profile`
- `GET /api/v1/platform/distributor-portal`
- `GET /api/v1/platform/distributor-portal/outlets`
- `GET /api/v1/platform/distributor-portal/:organisationId/assignments`
- `POST /api/v1/platform/distributor-portal/:organisationId/assignments/:assignmentId/revoke`
- `POST /api/v1/platform/distributor-portal/:organisationId/review`
- `GET /api/v1/distributor-portal/outlets`
- `GET /api/v1/distributor-portal/dashboard`
- `GET /api/v1/distributor-portal/orders`
- `GET /api/v1/trade/profile`, `GET /api/v1/trade/partners`, `GET /api/v1/trade/catalogue/own`, `GET /api/v1/trade/products/own`
- `GET /api/v1/trade/visit-outlets`, `GET /api/v1/trade/visits`

All portal routes require authentication and organisation scope. Profile self-service requires an active DISTRIBUTOR organisation. Platform review requires the dedicated `distributor:review` permission. Profile edits reset verification to PENDING. Review and audit rows are append-only.

`PlatformDistributorWorkspace` supports auditable profile verification/rejection and outlet assignment creation, territory/note updates, and revocation. Existing `POST /api/v1/platform/distributor-assignments` remains the assignment provisioning entry point. It requires platform admin context and an active verified distributor plus an active outlet belonging to an active retailer/bar organisation. Assignment edits reactivate the same distributor/outlet pair; revocation disables the assignment without deleting its record. Both operations record the actor and audit evidence.

## UI
`DistributorPortalWorkspace` is mounted under Distributors navigation. It shows profile/verification, performance counts, assigned outlet network and supplier-side orders. Order status actions reuse existing trade order transition rules. Dispatch adds a `DISPATCH_NOTE` fulfilment evidence event.

`TradePortalWorkspace` supports partner profile submission, buyer supplier discovery and relationship requests, supplier relationship decisions, own-catalogue management, purchase order creation/cancellation and supplier order transitions. Order participants can inspect and append dispatch/receipt evidence. Sales Representatives with `trade:visit` use assignment-scoped outlet discovery and representative-scoped check-in/check-out history; they do not need `trade:read` to use field visits.

## Financial and regulatory boundaries
No stock movement, GRN, invoice, AP, payout or GL journal is created by distributor dispatch. Alcohol sale remains subject to the authoritative outlet licence, excise, tax and transaction controls. The portal is not a substitute for legal verification, distributor KYC, credit approval or statutory documentation.

## Tests
- `apps/api/test/p638DistributorPortalRouteBoundary.test.ts`
- `apps/api/test/p638DistributorPortalHttpIntegration.test.ts`
- `tests/frontend/p638-distributor-portal.spec.ts`
- `tests/frontend/platform-trade-oversight.spec.ts`
- `tests/frontend/trade-portal.spec.ts`
- `scripts/verify-p638-distributor-portal.mjs`

The browser and HTTP tests are authored source. Trade API tests, web build and isolated Platform Admin/participant browser flows have been run; PostgreSQL-backed role UAT and broader release acceptance remain open.
