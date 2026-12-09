# Retail Manager — Role Test Guide

**Role code:** `RETAIL_MANAGER`

Retail operational manager with assigned retail outlet access.

## Login credentials

| Field | Value |
|---|---|
| Username / email | `retail.manager@demo.acp.local` |
| Password | Shared local demo password in the root `.demo-credentials.txt` file generated after seeding |
| Web URL | Use the URL printed by `./scripts/start.sh`; the port can vary if another app is using the default. |
| Environment | Disposable local development database only |

Do not use these accounts with real customer, payment, licence or alcohol transaction data. The credential file is local-only and must not be committed or shared.

## Role-specific test cases

| Test ID | Test | Expected result |
|---|---|---|
| RETAIL_MANAGER-TC-01 | Confirm only assigned retail/bar outlets appear where applicable. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| RETAIL_MANAGER-TC-02 | Open the retail shift and inspect its opening float and tender expectation. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| RETAIL_MANAGER-TC-03 | Create or submit a stock count and inspect the approval workflow. | The action is accepted only when the workflow preconditions and role grant are satisfied; the new state is visible after refresh and audit evidence is retained where required. |
| RETAIL_MANAGER-TC-04 | Review the purchase order and received quantity. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| RETAIL_MANAGER-TC-05 | Open retail POS and create a demo non-alcoholic transaction. | The action is accepted only when the workflow preconditions and role grant are satisfied; the new state is visible after refresh and audit evidence is retained where required. |
| RETAIL_MANAGER-TC-06 | Open returns/refunds and inspect the seeded sale; verify a refund requires reason and authorised review. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| RETAIL_MANAGER-TC-07 | Open Offline Reconciliation and inspect the review-required diagnostic event; do not post it as a sale. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| RETAIL_MANAGER-TC-08 | Open Device Fleet in read-only mode and inspect device health/command state, binding history, and audit history. Attempt to bind a device and queue a command. | Read-only fleet data is organisation-scoped; command status is not represented as device execution; manage APIs reject this role and no state changes occur. |
| RETAIL_MANAGER-TC-09 | Attempt a platform-only or owner-only action and verify it is denied. | API returns 403/404; no record, permission or state changes and no cross-tenant data is disclosed. |

## Cross-role security checks

- Sign in as `RETAIL_MANAGER` and confirm the navigation reflects only this role’s grants.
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
