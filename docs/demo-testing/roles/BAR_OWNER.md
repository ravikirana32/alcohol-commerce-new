# Bar Owner — Role Test Guide

**Role code:** `BAR_OWNER`

Bar owner for tables, tabs, bar inventory, shifts and device operations.

## Login credentials

| Field | Value |
|---|---|
| Username / email | `bar.owner@demo.acp.local` |
| Password | Shared local demo password in the root `.demo-credentials.txt` file generated after seeding |
| Web URL | Use the URL printed by `./scripts/start.sh`; the port can vary if another app is using the default. |
| Environment | Disposable local development database only |

Do not use these accounts with real customer, payment, licence or alcohol transaction data. The credential file is local-only and must not be committed or shared.

## Role-specific test cases

| Test ID | Test | Expected result |
|---|---|---|
| BAR_OWNER-TC-01 | Switch to Demo Bar Outlet and open the table map. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| BAR_OWNER-TC-02 | Inspect tables T01, T02 and T03 and their capacities. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| BAR_OWNER-TC-03 | Open the seeded tab DEMO-B-0001 on T01. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| BAR_OWNER-TC-04 | Add a demo mocktail item and verify line totals. | The action is accepted only when the workflow preconditions and role grant are satisfied; the new state is visible after refresh and audit evidence is retained where required. |
| BAR_OWNER-TC-05 | Send a KOT/preparation action if available in the UI and inspect its status history. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| BAR_OWNER-TC-06 | Inspect bar inventory/open-bottle and peg workspaces; do not treat fictional alcohol items as legally authorised stock. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| BAR_OWNER-TC-07 | Review the closed bar shift and its declared/expected cash. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| BAR_OWNER-TC-08 | Open Device Fleet and inspect the pending demo device; test only non-financial command workflows. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| BAR_OWNER-TC-09 | Attempt a cross-tenant resource URL and verify it is denied. | API returns 403/404; no record, permission or state changes and no cross-tenant data is disclosed. |

## Cross-role security checks

- Sign in as `BAR_OWNER` and confirm the navigation reflects only this role’s grants.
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
