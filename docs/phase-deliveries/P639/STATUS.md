# P639 — CRM, loyalty and consumer experience

**Version:** `0.639.0-dev`  
**Baseline:** P513–P638 cumulative `0.638.0-dev`  
**Status:** Source implementation delivered; runtime/database/browser and business/legal acceptance remain open.

## Delivered source scope
- Dedicated CRM & Loyalty workspace with customer creation/update, directory/search, consent capture/withdrawal and privacy request intake.
- Tenant-scoped customer list/detail/update endpoints and consent history.
- Append-only purpose-specific consent evidence and loyalty point-event ledger.
- Loyalty account creation, completed-sale-linked earning and redemption requiring current LOYALTY-purpose consent, and refund/void reward reversal.
- Idempotency keys and transaction boundaries for loyalty mutations; refund reversal refuses to create a negative customer points balance when rewards have already been spent.
- Customer segments with basic status/points filters and marketing-consent filtering for segment eligibility.
- Privacy request intake for access/export, rectification, erasure, restriction and consent withdrawal. Requests are queued; no automatic deletion/export is claimed.
- Consumer discovery read endpoint remains authenticated, read-only and feature-flagged off unless `CONSUMER_DISCOVERY_ENABLED=true`; it requires jurisdiction-specific publication approval and exposes no inventory, price, order, booking or alcohol-purchase capability.
- Existing consumer listing review now records jurisdiction-specific approval evidence.

## Not delivered / open
- Points expiry allocation/reconciliation, membership tiers and complete loyalty liability accounting.
- Sale/refund hooks across all retail and bar transaction paths; the P639 earning route is explicitly linked to completed retail sales only.
- Full privacy export, erasure/anonymisation execution, legal-hold and retention workflow.
- Customer support case/SLA workspace, campaign dispatch, provider delivery, preference-centre/self-service consumer identity.
- Consumer frontend, consumer order/booking and any alcohol purchase capability. These remain disabled pending jurisdiction-specific product/legal release approval.
- Runtime PostgreSQL migration/API/browser E2E, semantic typecheck/build and business/legal acceptance.

## Verification boundary
Static source verifier, syntax transpilation and historical checks are reported separately from runtime tests. No PostgreSQL, authenticated DB integration or real browser execution is claimed unless the phase report contains actual successful logs.

## New open gaps
`CRM-639-01` through `CRM-639-15` are appended to the root and docs master gap registers. Earlier unresolved gaps are retained unchanged. P585 release gates remain 13/13 `NOT_RUN`; production remains NO-GO.
