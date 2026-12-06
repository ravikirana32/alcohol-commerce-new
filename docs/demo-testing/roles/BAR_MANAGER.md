# Bar Manager — Role Test Guide

**Role code:** `BAR_MANAGER`

Bar floor manager for tabs, KOT, shift control and inventory oversight.

## Login credentials

| Field | Value |
|---|---|
| Username / email | `bar.manager@demo.acp.local` |
| Password | Shared local demo password in the root `.demo-credentials.txt` file generated after seeding |
| Web URL | Use the URL printed by `./scripts/start.sh`; the port can vary if another app is using the default. |
| Environment | Disposable local development database only |

Do not use these accounts with real customer, payment, licence or alcohol transaction data. The credential file is local-only and must not be committed or shared.

## Role-specific test cases

| Test ID | Test | Expected result |
|---|---|---|
| BAR_MANAGER-TC-01 | Open the bar table map and select T01. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| BAR_MANAGER-TC-02 | Inspect DEMO-B-0001 and its mocktail line. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| BAR_MANAGER-TC-03 | Add a line, update quantity and verify recalculated totals. | The action is accepted only when the workflow preconditions and role grant are satisfied; the new state is visible after refresh and audit evidence is retained where required. |
| BAR_MANAGER-TC-04 | Inspect KOT/preparation state transitions. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| BAR_MANAGER-TC-05 | Review bar shift tenders and variance information. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| BAR_MANAGER-TC-06 | Open stock/peg inventory and inspect the demo balances. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| BAR_MANAGER-TC-07 | Open Offline Reconciliation and inspect diagnostic events without posting. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| BAR_MANAGER-TC-08 | Attempt to change tenant configuration or brand profile; verify denial. | API returns 403/404; no record, permission or state changes and no cross-tenant data is disclosed. |

## Cross-role security checks

- Sign in as `BAR_MANAGER` and confirm the navigation reflects only this role’s grants.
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
