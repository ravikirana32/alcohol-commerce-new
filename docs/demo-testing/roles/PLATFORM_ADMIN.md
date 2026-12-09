# Platform Administrator — Role Test Guide

**Role code:** `PLATFORM_ADMIN`

Global platform governance; use the seeded account only for local administration.

## Login credentials

| Field | Value |
|---|---|
| Username / email | `platform.admin@demo.acp.local` |
| Password | Shared local demo password in the root `.demo-credentials.txt` file generated after seeding |
| Web URL | Use the URL printed by `./scripts/start.sh`; the port can vary if another app is using the default. |
| Environment | Disposable local development database only |

Do not use these accounts with real customer, payment, licence or alcohol transaction data. The credential file is local-only and must not be committed or shared.

## Role-specific test cases

| Test ID | Test | Expected result |
|---|---|---|
| PLATFORM_ADMIN-TC-01 | Open Overview, then Platform Admin. Confirm tenant and active-plan counts match the seeded database. | Both workspaces load; directory counts reflect the applied filters and server-side pagination. |
| PLATFORM_ADMIN-TC-02 | Click **Add tenant**, inspect required fields, cancel, then reopen and provision a disposable test tenant with a reason. | Form opens in a modal; cancel creates nothing; successful provision creates a PENDING tenant and no payment or regulated operation. |
| PLATFORM_ADMIN-TC-03 | Filter/search the tenant directory, move between pages, clear filters and refresh. | Search/status filters and pagination reflect server results; no inline edit is needed to access actions. |
| PLATFORM_ADMIN-TC-04 | Open **Manage** for a disposable tenant. Try a short reason, then test activation/suspension/closure using the allowed lifecycle sequence. | Invalid reason is rejected; consequential actions ask for confirmation; each permitted transition is audited; CLOSED is terminal. Do not close a seeded tenant. |
| PLATFORM_ADMIN-TC-05 | Assign a plan to a disposable tenant; replace an existing live/trial plan only after confirmation. | Assignment requires a reason; the UI warns before cancelling a current subscription; assignment is trial-only and does not collect payment. |
| PLATFORM_ADMIN-TC-06 | Create a test plan, edit limits/entitlements/amount/name, and deactivate/reactivate it. | Create and edit forms are modal; invalid JSON/value types are rejected; changes are audited; deactivation does not cancel existing subscriptions. |
| PLATFORM_ADMIN-TC-07 | Open **Details** for a tenant. Review member list, invitation states and recent audit events. | Tenant-scoped data loads in the details modal; empty/error states are visible; no cross-tenant records are disclosed. |
| PLATFORM_ADMIN-TC-08 | Invite a tenant administrator for each tenant type using a test address; copy the one-time link, accept it, and sign in after tenant activation. | Correct administrator role is assigned; token is returned once and accepted once; new user sets a confirmed password, existing user proves current password; no automatic email is claimed. |
| PLATFORM_ADMIN-TC-09 | Revoke a pending invitation with a reason, then try the revoked/expired link; attempt an invitation for an existing tenant member. | Revocation is audited and blocks acceptance; expired/reused tokens fail; existing membership is not overwritten. |
| PLATFORM_ADMIN-TC-10 | Attempt platform endpoints as a tenant owner, ordinary user, expired/revoked session and non-platform administrator. | API denies each caller; hiding UI controls is not the security boundary. |
| PLATFORM_ADMIN-TC-11 | Attempt to use seeded tenants for destructive lifecycle or plan replacement tests. | Do not perform destructive actions on seeded tenants; use a disposable database for destructive acceptance and preserve seeded fixtures. |
| PLATFORM_ADMIN-TC-12 | On a disposable tenant, change a member role/status and assign/remove outlet access; try a foreign tenant outlet ID and attempt to revoke the last active tenant administrator. | Changes require a reason and are audited; foreign outlet IDs are rejected; the last active tenant administrator is protected. |
| PLATFORM_ADMIN-TC-13 | Configure plan limits for outlets, members, products and product variants; attempt one creation beyond each limit through both single-create and bulk/API paths. Also try an unknown limit key. | All four supported limits are enforced server-side with `PLAN_LIMIT_EXCEEDED`; unknown keys are rejected; missing keys remain unlimited. |
| PLATFORM_ADMIN-TC-14 | Set each portal entitlement to false and call the corresponding Brand, Distributor or Trade tenant API; then remove the key and retest. | Explicit false is denied with `SUBSCRIPTION_ENTITLEMENT_REQUIRED`; absent keys preserve access; platform administration remains available. |
| PLATFORM_ADMIN-TC-15 | Adjust a disposable subscription's status, trial end and renewal/end date with a reason; test expiry/cancellation and a manual renewal. | Valid changes are audited; dates are validated; no payment is charged and tenant access is not automatically suspended. |
| PLATFORM_ADMIN-TC-16 | Create a draft invoice, issue or void it, record evidence of a transfer completed outside the app, review it, and test partial/over-total evidence. | Only issued invoices accept evidence; accepted evidence cannot exceed invoice amount; invoice becomes paid only when accepted total equals amount; no payment/settlement/GL is initiated. |
| PLATFORM_ADMIN-TC-17 | Create and triage an internal support case, add notes, resolve it with a resolution, and attempt tenant impersonation. | Case actions and internal notes are audited; resolution is required to close/resolve; no impersonation or tenant-facing delivery exists. |
| PLATFORM_ADMIN-TC-18 | Open **Organisation & Team**, search/filter the tenant directory, move through pages, inspect a tenant's team, outlets, invitations and audit activity, then use a disposable tenant to update a member, outlet access and tenant status. Create and revoke a tenant-admin invitation. | Directory results are server-paginated; details stay scoped to the selected tenant; mutations require audit reasons and respect role/last-admin/status guards; invitation token is shown once; no email is sent. |
| PLATFORM_ADMIN-TC-19 | Open **Offline & Devices**, select a tenant device, inspect its command/binding/audit history, and use the explicit tenant-scoped controls to register a public key, verify a device challenge, bind/unbind, queue an allow-listed command, and revoke with a reason. Try a foreign tenant outlet ID and a platform organisation target. | Platform device actions require the platform fleet-manage grant, target a validated tenant organisation, and are written to that tenant device audit. Foreign outlets and platform organisations are rejected; command state is explicitly not device-verified. Use disposable device keys and tenants. |

## Cross-role security checks

- Sign in as `PLATFORM_ADMIN` and confirm the navigation reflects only this role’s grants.
- Copy a resource URL from another role and try to open it directly; the API must enforce permissions, not merely hide navigation.
- Verify tenant users cannot access a different organisation or unassigned outlet by changing an ID; expect a safe 403/404. As Platform Admin, verify every device mutation names an explicit non-platform tenant and rejects outlets/devices from any other tenant.
- Confirm disabled integrations remain disabled: live payments, live notifications, consumer alcohol purchase and offline financial posting.
- Record actual outcome, API response, screenshot/evidence reference and defect ID for every failed case.

## Test execution record

| Field | Record |
|---|---|
| Tester |  |
| Date/time |  |
| Build/version | `0.643.0-dev` |
| Browser |  |
| Result | NOT RUN — P644 database/browser acceptance requires a disposable PostgreSQL environment |
| Defects |  |
