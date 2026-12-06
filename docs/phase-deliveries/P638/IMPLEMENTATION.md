# P638 Implementation — Distributor Portal and Trade Partner App

## Architecture
P638 extends the existing distributor and B2B trade foundations rather than duplicating them. It uses the existing `distributor_profiles`, `distributor_outlet_assignments`, `trade_relationships`, `trade_orders`, `trade_order_lines` and `trade_order_fulfilment_events` tables. Migration 299 adds profile metadata, assignment audit columns, immutable review evidence and distributor portal audit events.

## API
- `GET /api/v1/distributor-portal/profile`
- `PUT /api/v1/distributor-portal/profile`
- `POST /api/v1/platform/distributor-portal/:organisationId/review`
- `GET /api/v1/distributor-portal/outlets`
- `GET /api/v1/distributor-portal/dashboard`
- `GET /api/v1/distributor-portal/orders`

All portal routes require authentication and organisation scope. Profile self-service requires an active DISTRIBUTOR organisation. Platform review requires the dedicated `distributor:review` permission. Profile edits reset verification to PENDING. Review and audit rows are append-only.

Existing `POST /api/v1/platform/distributor-assignments` remains the assignment provisioning entry point. It requires platform admin context and now requires a verified distributor and an active outlet belonging to an active retailer/bar organisation, captures the actor and writes distributor audit evidence.

## UI
`DistributorPortalWorkspace` is mounted under Distributors navigation. It shows profile/verification, performance counts, assigned outlet network and supplier-side orders. Order status actions reuse existing trade order transition rules. Dispatch adds a `DISPATCH_NOTE` fulfilment evidence event.

## Financial and regulatory boundaries
No stock movement, GRN, invoice, AP, payout or GL journal is created by distributor dispatch. Alcohol sale remains subject to the authoritative outlet licence, excise, tax and transaction controls. The portal is not a substitute for legal verification, distributor KYC, credit approval or statutory documentation.

## Tests
- `apps/api/test/p638DistributorPortalRouteBoundary.test.ts`
- `apps/api/test/p638DistributorPortalHttpIntegration.test.ts`
- `tests/frontend/p638-distributor-portal.spec.ts`
- `scripts/verify-p638-distributor-portal.mjs`

The browser and HTTP tests are authored source; execution depends on installed dependencies and configured test environment.
