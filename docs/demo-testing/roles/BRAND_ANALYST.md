# Brand Analyst — Role Test Guide

**Role code:** `BRAND_ANALYST`

Read-only brand analytics and campaign visibility.

## Login credentials

| Field | Value |
|---|---|
| Username / email | `brand.analyst@demo.acp.local` |
| Password | Shared local demo password in the root `.demo-credentials.txt` file generated after seeding |
| Web URL | Use the URL printed by `./scripts/start.sh`; the port can vary if another app is using the default. |
| Environment | Disposable local development database only |

Do not use these accounts with real customer, payment, licence or alcohol transaction data. The credential file is local-only and must not be committed or shared.

## Role-specific test cases

| Test ID | Test | Expected result |
|---|---|---|
| BRAND_ANALYST-TC-01 | Open the Brand Portal and confirm the brand organisation context. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| BRAND_ANALYST-TC-02 | Open campaign list and inspect Demo Awareness Campaign. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| BRAND_ANALYST-TC-03 | Open analytics/reports and inspect available brand performance summaries. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| BRAND_ANALYST-TC-04 | Compare target outlet information with the active trade relationship. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| BRAND_ANALYST-TC-05 | Attempt to edit brand profile; verify denial. | API returns 403/404; no record, permission or state changes and no cross-tenant data is disclosed. |
| BRAND_ANALYST-TC-06 | Attempt to create, approve or activate a campaign; verify denial. | API returns 403/404; no record, permission or state changes and no cross-tenant data is disclosed. |
| BRAND_ANALYST-TC-07 | Attempt to access retailer customer PII; verify it is not exposed without permission. | API returns 403/404; no record, permission or state changes and no cross-tenant data is disclosed. |
| BRAND_ANALYST-TC-08 | Confirm no campaign result implies a live advertisement or financial settlement. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |

## Cross-role security checks

- Sign in as `BRAND_ANALYST` and confirm the navigation reflects only this role’s grants.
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
