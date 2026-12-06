# Sales Representative — Role Test Guide

**Role code:** `SALES_REP`

Field sales and assigned trade relationship activities.

## Login credentials

| Field | Value |
|---|---|
| Username / email | `sales.rep@demo.acp.local` |
| Password | Shared local demo password in the root `.demo-credentials.txt` file generated after seeding |
| Web URL | Use the URL printed by `./scripts/start.sh`; the port can vary if another app is using the default. |
| Environment | Disposable local development database only |

Do not use these accounts with real customer, payment, licence or alcohol transaction data. The credential file is local-only and must not be committed or shared.

## Role-specific test cases

| Test ID | Test | Expected result |
|---|---|---|
| SALES_REP-TC-01 | Open the trade/field sales workspace and inspect assigned retailer outlet. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| SALES_REP-TC-02 | Open the outlet profile and verify only permitted contact and business information is visible. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| SALES_REP-TC-03 | Create a planned field visit with a demo note. | The action is accepted only when the workflow preconditions and role grant are satisfied; the new state is visible after refresh and audit evidence is retained where required. |
| SALES_REP-TC-04 | Record check-in/check-out evidence where supported. | The action is accepted only when the workflow preconditions and role grant are satisfied; the new state is visible after refresh and audit evidence is retained where required. |
| SALES_REP-TC-05 | Inspect distributor/brand trade catalogue visibility. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| SALES_REP-TC-06 | Create or draft a trade order only if the UI grants that permission. | The action is accepted only when the workflow preconditions and role grant are satisfied; the new state is visible after refresh and audit evidence is retained where required. |
| SALES_REP-TC-07 | Attempt to approve distributor profile or change territory assignments; verify denial. | API returns 403/404; no record, permission or state changes and no cross-tenant data is disclosed. |
| SALES_REP-TC-08 | Attempt to view customer marketing consent or finance details; verify denial. | API returns 403/404; no record, permission or state changes and no cross-tenant data is disclosed. |

## Cross-role security checks

- Sign in as `SALES_REP` and confirm the navigation reflects only this role’s grants.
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
