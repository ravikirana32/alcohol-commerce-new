# Bartender — Role Test Guide

**Role code:** `BARTENDER`

Bar service role focused on tables, tabs and preparation.

## Login credentials

| Field | Value |
|---|---|
| Username / email | `bartender@demo.acp.local` |
| Password | Shared local demo password in the root `.demo-credentials.txt` file generated after seeding |
| Web URL | Use the URL printed by `./scripts/start.sh`; the port can vary if another app is using the default. |
| Environment | Disposable local development database only |

Do not use these accounts with real customer, payment, licence or alcohol transaction data. The credential file is local-only and must not be committed or shared.

## Role-specific test cases

| Test ID | Test | Expected result |
|---|---|---|
| BARTENDER-TC-01 | Open the bar workspace and verify the assigned bar outlet. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| BARTENDER-TC-02 | Open T01 and inspect DEMO-B-0001. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| BARTENDER-TC-03 | Add a demo beverage line to a tab. | The action is accepted only when the workflow preconditions and role grant are satisfied; the new state is visible after refresh and audit evidence is retained where required. |
| BARTENDER-TC-04 | Send the order to preparation/KOT and inspect status. | The action is accepted only when the workflow preconditions and role grant are satisfied; the new state is visible after refresh and audit evidence is retained where required. |
| BARTENDER-TC-05 | Update the line or preparation state using the permitted workflow. | The action is accepted only when the workflow preconditions and role grant are satisfied; the new state is visible after refresh and audit evidence is retained where required. |
| BARTENDER-TC-06 | Attempt to close a shift or change finance settings; verify denial. | API returns 403/404; no record, permission or state changes and no cross-tenant data is disclosed. |
| BARTENDER-TC-07 | Attempt to access retail owner, brand or distributor administration; verify denial. | API returns 403/404; no record, permission or state changes and no cross-tenant data is disclosed. |
| BARTENDER-TC-08 | Log out and verify session termination. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |

## Cross-role security checks

- Sign in as `BARTENDER` and confirm the navigation reflects only this role’s grants.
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
