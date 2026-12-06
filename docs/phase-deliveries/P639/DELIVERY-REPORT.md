# P639 delivery report

- Version: `0.639.0-dev`
- Baseline: P513–P638 cumulative `0.638.0-dev`
- Scope: CRM, loyalty and consumer experience vertical slice.

## Implemented
Dedicated CRM & Loyalty web workspace; tenant-scoped customer list/create/update; purpose-specific consent capture and withdrawal; append-only consent evidence; loyalty point events with idempotency and transaction handling; completed-retail-sale-linked earn; redemption; refund/void reversal; basic customer segmentation; privacy request intake; jurisdiction-gated read-only consumer discovery with a global feature flag default-off.

## Explicit controls
- Consent and loyalty events cannot be updated/deleted in the database; corrections require new evidence.
- Customer and sale relationships are organisation-scoped.
- Loyalty earning requires a completed retail sale linked to an active customer.
- Consumer discovery does not expose inventory, prices, ordering, bookings or alcohol purchase.
- Privacy erasure is not automated; requests require authorised retention/legal review.
- AI remains disabled. Live marketing dispatch remains unavailable.

## Verification
See `reports/P639-*`. Static verification and source test presence are not runtime proof. PostgreSQL migration execution, authenticated API/database integration, Playwright execution, semantic typecheck/build and business/legal UAT are recorded separately.

## Outstanding
See `MASTER-OPEN-GAPS-REGISTER.md` for CRM-639-01..15 and all carried-forward gaps. Production remains NO-GO; P585 gates remain 13/13 NOT_RUN.
