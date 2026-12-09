# Outlet Manager — Role Test Guide

**Role code:** `OUTLET_MANAGER`

Outlet operations role across assigned retail and bar locations.

## Login credentials

| Field | Value |
|---|---|
| Username / email | `outlet.manager@demo.acp.local` |
| Password | Shared local demo password in the root `.demo-credentials.txt` file generated after seeding |
| Web URL | Use the URL printed by `./scripts/start.sh`; the port can vary if another app is using the default. |
| Environment | Disposable local development database only |

Do not use these accounts with real customer, payment, licence or alcohol transaction data. The credential file is local-only and must not be committed or shared.

## Role-specific test cases

| Test ID | Test | Expected result |
|---|---|---|
| OUTLET_MANAGER-TC-01 | Open the outlet selector and inspect both assigned demo outlets. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| OUTLET_MANAGER-TC-02 | Review retail and bar operating modes and table setup. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| OUTLET_MANAGER-TC-03 | Inspect open and closed shift examples. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| OUTLET_MANAGER-TC-04 | Review stock balances and movement history. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| OUTLET_MANAGER-TC-05 | Open trade orders and inspect DEMO-TRADE-0001. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| OUTLET_MANAGER-TC-06 | Review CRM customer records without changing consent unless deliberately testing consent capture. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| OUTLET_MANAGER-TC-07 | Inspect offline sync health and the seeded review-required diagnostic. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| OUTLET_MANAGER-TC-08 | Attempt to change platform-wide settings and verify denial. | API returns 403/404; no record, permission or state changes and no cross-tenant data is disclosed. |
| OUTLET_MANAGER-TC-09 | Open Offline & Devices and inspect the assigned organisation's device fleet and health; attempt device binding, command, enrollment, and revocation actions. | Fleet visibility is limited to the organisation and actions are hidden/denied without manage permission; no cross-tenant device or outlet data is disclosed. |

## Cross-role security checks

- Sign in as `OUTLET_MANAGER` and confirm the navigation reflects only this role’s grants.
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
