# Retail Owner — Role Test Guide

**Role code:** `RETAIL_OWNER`

Retail tenant owner for catalogue, inventory, retail POS and outlet operations.

## Login credentials

| Field | Value |
|---|---|
| Username / email | `retail.owner@demo.acp.local` |
| Password | Shared local demo password in the root `.demo-credentials.txt` file generated after seeding |
| Web URL | Use the URL printed by `./scripts/start.sh`; the port can vary if another app is using the default. |
| Environment | Disposable local development database only |

Do not use these accounts with real customer, payment, licence or alcohol transaction data. The credential file is local-only and must not be committed or shared.

## Role-specific test cases

| Test ID | Test | Expected result |
|---|---|---|
| RETAIL_OWNER-TC-01 | Open the retail workspace and confirm Demo Retail Outlet is selected. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| RETAIL_OWNER-TC-02 | Open catalogue and inspect all six fictional demo beverage products. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| RETAIL_OWNER-TC-03 | Open inventory and inspect opening stock balances and receipt movement evidence. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| RETAIL_OWNER-TC-04 | Open procurement and inspect DEMO-PO-001 and its partially received line. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| RETAIL_OWNER-TC-05 | Open retail POS and inspect the seeded completed receipt DEMO-R-0001. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| RETAIL_OWNER-TC-06 | Create a new non-alcoholic demo sale and verify receipt/payment totals. | The action is accepted only when the workflow preconditions and role grant are satisfied; the new state is visible after refresh and audit evidence is retained where required. |
| RETAIL_OWNER-TC-07 | Open CRM and inspect the two demo customers; grant consent only as a test action. | The action is accepted only when the workflow preconditions and role grant are satisfied; the new state is visible after refresh and audit evidence is retained where required. |
| RETAIL_OWNER-TC-08 | Open shift management and inspect DEMO-SHIFT-OPEN; close only after recording expected/declared tender values. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| RETAIL_OWNER-TC-09 | Open reports and compare sales, stock and shift figures; confirm no live provider settlement is implied. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| RETAIL_OWNER-TC-10 | Open **Offline & Devices**. Register a disposable device public key, complete its short-lived signed challenge, bind it to an organisation outlet, queue an allow-listed command, inspect history, unbind, then revoke with a reason. | Only a verified key becomes trusted; only trusted devices can be bound or receive commands; outlet IDs remain organisation-scoped; command status says queued rather than executed; revocation releases the binding and cancels pending commands with audit evidence. Use a disposable device key. |

## Cross-role security checks

- Sign in as `RETAIL_OWNER` and confirm the navigation reflects only this role’s grants.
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
