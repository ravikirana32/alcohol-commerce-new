# Brand Administrator — Role Test Guide

**Role code:** `BRAND_ADMIN`

Brand organisation profile, campaigns, assets and partner engagement.

## Login credentials

| Field | Value |
|---|---|
| Username / email | `brand.admin@demo.acp.local` |
| Password | Shared local demo password in the root `.demo-credentials.txt` file generated after seeding |
| Web URL | Use the URL printed by `./scripts/start.sh`; the port can vary if another app is using the default. |
| Environment | Disposable local development database only |

Do not use these accounts with real customer, payment, licence or alcohol transaction data. The credential file is local-only and must not be committed or shared.

## Role-specific test cases

| Test ID | Test | Expected result |
|---|---|---|
| BRAND_ADMIN-TC-01 | Open the dedicated Brand Portal and verify ACP Local Demo Brand context. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| BRAND_ADMIN-TC-02 | Inspect the brand profile and confirm verification status is PENDING. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| BRAND_ADMIN-TC-03 | Edit a profile field and confirm verification returns to PENDING if applicable. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| BRAND_ADMIN-TC-04 | Open the asset reference library and inspect demo metadata only. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| BRAND_ADMIN-TC-05 | Open Demo Awareness Campaign and confirm status is DRAFT. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| BRAND_ADMIN-TC-06 | Inspect eligible outlet targeting and the brand-to-retailer relationship. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| BRAND_ADMIN-TC-07 | Submit a draft campaign for platform review; do not self-approve it. | The action is accepted only when the workflow preconditions and role grant are satisfied; the new state is visible after refresh and audit evidence is retained where required. |
| BRAND_ADMIN-TC-08 | Inspect claims/review areas and confirm no financial payout or GL posting is generated. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| BRAND_ADMIN-TC-09 | Attempt to access distributor profile data outside the brand scope; verify denial. | API returns 403/404; no record, permission or state changes and no cross-tenant data is disclosed. |

## Cross-role security checks

- Sign in as `BRAND_ADMIN` and confirm the navigation reflects only this role’s grants.
- Copy a resource URL from another role and try to open it directly; the API must enforce permissions, not merely hide navigation.
- Attempt to access a different organisation or unassigned outlet by changing an ID; expect a safe 403/404 response without data leakage.
- Confirm disabled integrations remain disabled: live payments, live notifications, consumer alcohol purchase and offline financial posting.
- Record actual outcome, API response, screenshot/evidence reference and defect ID for every failed case.

## Test execution record

| Field | Record |
|---|---|
| Tester |  |
| Date/time |  |
| Build/version | `0.643.0-dev` |
| Browser |  |
| Result | NOT RUN |
| Defects |  |
