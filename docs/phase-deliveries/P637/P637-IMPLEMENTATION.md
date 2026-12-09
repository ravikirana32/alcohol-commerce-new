# P637 — Dedicated Brand Portal implementation

Version: `0.637.0-dev`  
Baseline: P513–P636 cumulative `0.636.0-dev`

## Scope delivered

- Dedicated `BrandPortalWorkspace` in the Brands navigation; Distributors and Trade Partners continue using the existing Trade Portal workspace.
- Brand-only organisation guard for profile, asset, campaign and claim administration.
- Brand profile upsert with contact details, tagline, website and controlled HTTPS/S3 logo reference; platform review records verification decision.
- Brand asset reference library with campaign ownership validation. This registers references only; binary upload, malware scanning, CDN lifecycle and retention are not implemented.
- Eligible outlet listing based on active brand-to-buyer trade relationships and active outlet/organisation state.
- Campaign draft creation with outlet targeting; target outlet must be covered by active brand relationship and belong to an active outlet.
- Explicit campaign submission and separate platform review. Approval requires a legal/compliance approval reference; activation rechecks the approval evidence.
- Outlet-side available campaign listing, scoped to active targeted outlets and active relationship.
- Campaign claims with claim reference, requested benefit amount and 1–10 HTTPS/S3 evidence references; brand can approve/reject with a review note.
- Claims are evidence and review records only. No AP, GL, settlement or payout is created.
- Append-only profile review, campaign review, claim review and portal audit evidence tables; claim identity/evidence fields are immutable after submission. Profile edits reset verification to PENDING.
- Platform Admin brand oversight provides a cross-tenant profile directory and submitted-campaign queue with status/search filters, review summaries and accessible evidence-reference dialogs. Profile decisions are limited to pending Brand profiles; campaign approval requires a distinct legal/compliance reference.

## Database

Migration: `apps/api/src/db/298_p637_brand_portal_governance.sql`

Adds profile metadata, campaign `updated_at`, campaign/profile review history, campaign claims and portal audit events. Audit and review records reject UPDATE/DELETE through database triggers.

## APIs

- `GET/PUT /api/v1/brand-portal/profile`
- `GET /api/v1/brand-portal/overview`
- `GET/POST /api/v1/brand-portal/assets`
- `GET /api/v1/brand-portal/eligible-outlets`
- `GET/POST /api/v1/brand-portal/campaigns`
- `POST /api/v1/brand-portal/campaigns/:id/submit`
- `POST /api/v1/platform/brand-portal/campaigns/:id/review`
- `POST /api/v1/brand-portal/campaigns/:id/activate`
- `GET /api/v1/brand-portal/available-campaigns`
- `GET /api/v1/brand-portal/claims` (brand view)
- `GET /api/v1/brand-portal/my-claims` (outlet view)
- `POST /api/v1/brand-portal/campaigns/:id/claims`
- `POST /api/v1/brand-portal/claims/:id/review`
- `POST /api/v1/platform/brand-portal/profiles/:organisationId/review`
- `GET /api/v1/platform/brand-portal/profiles`
- `GET /api/v1/platform/brand-portal/campaigns`

## Safety boundaries

- Existing `/brands/campaigns` endpoints remain for backwards compatibility; the new dedicated portal APIs enforce active organisation, brand type and trade relationship checks.
- Platform approval is distinct from brand drafting. Legal approval reference is mandatory before campaign approval and activation.
- Claim approval is not financial approval and does not generate a payable or payout.
- Asset registration stores URI metadata only; it does not upload or validate the underlying file.
- Brand portal metrics are counts/register data, not commercial performance analytics; privacy-aware aggregate analytics remain open.
