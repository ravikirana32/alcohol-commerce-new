# P627 — Platform Super Admin and SaaS tenant lifecycle

**Version:** `0.627.0-dev`  
**Baseline:** P513–P626 cumulative `0.626.0-dev`  
**Scope:** Platform-level tenant lifecycle, subscription catalogue and Super Admin UI.

## Implemented

1. Added migration `290_p627_saas_tenant_lifecycle.sql` to extend subscription plans with description, currency, billing interval, amount in minor currency units, limits, entitlements and update timestamp; extend tenant subscriptions with trial/cancellation/metadata fields; and create indexed, actor-attributed tenant lifecycle events.
2. Hardened platform router with authentication, `platform:manage` permission and a second database-backed `isPlatformAdmin`/null-organisation check.
3. Added tenant directory with status/search/pagination filters.
4. Added tenant provisioning in `PENDING` status, optional trial plan assignment, and transactional lifecycle/audit events.
5. Added guarded tenant status transitions: PENDING → ACTIVE/SUSPENDED/CLOSED; ACTIVE → SUSPENDED/CLOSED; SUSPENDED → ACTIVE/CLOSED; CLOSED is terminal. A reason is mandatory.
6. Added subscription plan catalogue read/create/update with typed limits and boolean entitlements; plan creation and updates are transactional and audited with a required reason. Authentication now rejects organisation-scoped requests when the tenant is not ACTIVE, so suspension/pending/closed state is enforced on the next authenticated request.
7. Added subscription assignment using active plans, transactional replacement of prior live/trial subscriptions, and explicit billing-disabled metadata.
8. Added dedicated Platform Admin web workspace with tenant directory, provision form, lifecycle controls, plan catalogue and assignment flow. Navigation is gated by `platform:manage`.
9. Added HTTP boundary tests and a P627 static verifier.
10. Updated the master feature matrix and root delivery/gap/roadmap documents.

## Safety boundaries

- Tenant status activation is not an alcohol outlet licence approval and cannot bypass licence/capability validation.
- Subscription plan entitlements are commercial feature flags, not legal authorisations.
- No live payment capture, provider dispatch, subscription auto-dunning or automatic tenant suspension for unpaid invoices is implemented.
- Provisioning creates a pending tenant. No user credentials or owner membership are created by this phase.
- No consumer discovery or AI feature flag is enabled.

## Remaining boundaries after P644

- Provider-based billing, tax calculation, payment capture, proration, metering, dunning, and automated non-payment suspension remain disabled and require separate integrations/policy approval.
- Invitation delivery remains manual. Authenticated runtime acceptance and all mutation workflows still require disposable-database/browser acceptance.
- Platform support is internal case tracking only; no tenant impersonation or external delivery exists.
- Plan-limit enforcement covers outlets, tenant members/invitations, products and product variants. It does not claim metering or quota enforcement for other tables/resources.
- Entitlement enforcement covers the Brand Portal, Distributor Portal and Trade Portal tenant APIs. Missing entitlement keys preserve access; legal/licence gates remain independent.
- Clean-install and upgrade-path PostgreSQL migration execution remains required before deployment.

## P643 Platform Admin usability and onboarding follow-up

The Platform Admin workspace was revised after the P627 acceptance guide exposed that the provision and plan forms occupied the main page and tenant actions were compressed into table cells.

- Provisioning and plan create/edit now open accessible dialog forms; directory and plan catalogues use dedicated responsive tables with explicit row actions rather than inline editing.
- Tenant details now show members, invitation status, and recent audited platform events. Lifecycle changes and subscription assignment are grouped in a tenant management dialog with reason validation and confirmation for consequential actions.
- Platform admins can create and revoke one-time tenant-administrator invitations. Role mapping is derived from the tenant type (retailer → retail owner, bar operator → bar owner, brand → brand administrator, distributor → distributor administrator). Invitation creation returns its secret token once; delivery remains manual through an approved channel.
- The dedicated **Organisation & Team** workspace now provides a searchable, status-filtered, paginated cross-tenant directory. Selecting a tenant exposes team memberships, outlet assignments, invitations and audit activity; audited dialogs support tenant lifecycle changes, member role/status updates, outlet access changes and administrator invitation create/revoke. Invitation tokens are shown once and closed tenants cannot receive new invitations.
- `/accept-invitation` provides the password setup/confirmation experience. Existing active accounts must prove their current password; active or pending memberships cannot be overwritten, while a valid explicit invite can reactivate a suspended/revoked membership. Acceptance does not activate a pending/suspended tenant.
- No email provider, impersonation, billing collection, licence approval, or enforcement of plan limits/entitlements was added.
- Authenticated PostgreSQL/browser end-to-end acceptance remains required; static/API boundary checks are not a substitute.

## P644 standalone Platform Admin controls

- Added platform-scoped, audited tenant-member role/status updates and outlet assignment. Tenant ownership is checked server-side, role options are tenant-type-specific, and the final active tenant administrator is protected.
- Supported plan-limit keys are `outlets`, `members`, `products`, and `product_variants`. PostgreSQL triggers enforce these limits across API insert/update paths, using transaction-scoped advisory locks to avoid concurrent over-allocation. Missing keys or tenants without an eligible subscription remain unlimited for compatibility.
- Supported entitlement keys are `brand_portal`, `distributor_portal`, and `trade_portal`. An explicit `false` denies the matching tenant API; missing keys preserve existing access. Platform administrators bypass tenant plan gates.
- Added subscription status and end-date/trial-end management with required reasons and lifecycle/audit records. No automatic expiry job or tenant suspension is performed.
- Added manual draft/issued/void invoices and review of externally completed transfer evidence. Accepted evidence changes an invoice to paid only when the reviewed evidence total exactly matches the invoice. The application never initiates a payment, settlement or GL posting; tax calculation is not included.
- Added internal support cases, status/resolution updates and internal-only notes. No impersonation or tenant-facing message delivery is provided.
- `304_p644_platform_admin_completion.sql` adds the tables, fields, indexes and limit triggers. Apply through the normal migration startup against a disposable database before acceptance.
- Updated the Platform Admin UI with tenant member/access controls, subscription lifecycle, manual billing/evidence review, and internal support workflows.
- Focused API boundary/entitlement tests and web build pass. Database-trigger execution and authenticated browser mutations remain NOT RUN pending a disposable PostgreSQL environment.
