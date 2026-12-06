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

## Known gaps

- Subscription renewal, metered usage, proration, invoice generation, tax handling, dunning, cancellation policy and payment provider integration remain incomplete.
- Tenant owner invitation/provisioning handoff and tenant support/impersonation workflow remain incomplete; no impersonation endpoint is introduced.
- Tenant limits and entitlements are stored and displayed but are not yet enforced consistently at every API/UI capability boundary.
- No full platform-admin PostgreSQL/browser E2E run was possible in this execution environment.
- Review migration compatibility against a clean database and the full upgrade path before applying outside a disposable environment.
