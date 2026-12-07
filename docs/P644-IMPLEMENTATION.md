# P644 — Standalone Platform Admin workflows

## Delivered

- Platform-only member role/status changes and outlet access assignment, with tenant-type role validation, ownership checks, reason capture, audit events, and protection for the last active tenant administrator.
- Database-enforced plan limits for `outlets`, `members`, `products`, and `product_variants`. PostgreSQL triggers cover insert/re-activation paths, including product bulk imports; advisory transaction locks serialize quota checks. Missing keys or no eligible subscription mean unlimited, preserving existing plans.
- Explicit-false entitlement enforcement for tenant APIs in the Brand Portal (`brand_portal`), Distributor Portal (`distributor_portal`), and Trade Portal (`trade_portal`). Missing keys preserve access; platform administration is exempt.
- Subscription lifecycle controls for status, trial end, and renewal/end date, with an audit reason. No expiry worker or automatic tenant suspension was added.
- Manual billing records: draft invoices may be issued or voided; external transfer evidence is submitted and reviewed separately. The invoice is marked paid only when the accepted evidence total exactly matches the invoice. The app does not initiate transfers, settle funds, calculate invoice tax, or post GL entries.
- Internal platform support cases, status/resolution workflow, and internal-only notes. There is no tenant impersonation or external message delivery.
- Platform Admin page workflows for member/access management, subscription lifecycle, manual invoices/evidence review, and internal support.

## Migration and validation

Migration: `apps/api/src/db/304_p644_platform_admin_completion.sql`.
The application package version remains `0.643.0-dev`; release-version synchronization is not part of this follow-up.

Run against a disposable local database first:

```bash
./scripts/start.sh
npm run verify:p644
npm run test --workspace @acp/api -- --run test/p627PlatformAdminRoute.test.ts test/p644EntitlementMiddleware.test.ts
npm run build --workspace @acp/web
```

Authenticated mutation acceptance is in `P644-TEST-PLAN.md` and the Platform Admin role guide. It must use a disposable PostgreSQL database; the existing seeded demo organisations should not be used for destructive tests.

## Remaining boundaries

No email provider, payment processor, bank verification, tax handling, metering, proration, dunning, automated suspension, GL posting, or support impersonation is provided. Portal entitlements do not override organisation lifecycle, permission, excise licence, or other regulatory checks.

