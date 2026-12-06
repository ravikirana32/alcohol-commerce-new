# Cashier — Role Test Guide

**Role code:** `CASHIER`

Front-counter retail cashier; limited to checkout and assigned outlet.

## Login credentials

| Field | Value |
|---|---|
| Username / email | `cashier@demo.acp.local` |
| Password | Shared local demo password in the root `.demo-credentials.txt` file generated after seeding |
| Web URL | Use the URL printed by `./scripts/start.sh`; the port can vary if another app is using the default. |
| Environment | Disposable local development database only |

Do not use these accounts with real customer, payment, licence or alcohol transaction data. The credential file is local-only and must not be committed or shared.

## Role-specific test cases

| Test ID | Test | Expected result |
|---|---|---|
| CASHIER-TC-01 | Log in and confirm the retail POS workspace is available. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| CASHIER-TC-02 | Find DEMO-WATER-500 and add it to a new basket. | The permitted workflow completes and persists; restricted actions remain unavailable and server-side authorization is enforced. |
| CASHIER-TC-03 | Change quantity and verify line totals. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| CASHIER-TC-04 | Complete a local demo cash transaction and inspect the receipt. | The action is accepted only when the workflow preconditions and role grant are satisfied; the new state is visible after refresh and audit evidence is retained where required. |
| CASHIER-TC-05 | Search for DEMO-R-0001 and verify the completed sale is visible according to cashier policy. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| CASHIER-TC-06 | Attempt to edit product catalogue or stock balances; verify denial. | API returns 403/404; no record, permission or state changes and no cross-tenant data is disclosed. |
| CASHIER-TC-07 | Attempt to access bar-owner, finance and platform administration screens; verify denial. | API returns 403/404; no record, permission or state changes and no cross-tenant data is disclosed. |
| CASHIER-TC-08 | Log out and verify the session is invalidated. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |

## Cross-role security checks

- Sign in as `CASHIER` and confirm the navigation reflects only this role’s grants.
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
