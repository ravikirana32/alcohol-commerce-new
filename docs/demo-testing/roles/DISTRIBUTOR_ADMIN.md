# Distributor Administrator — Role Test Guide

**Role code:** `DISTRIBUTOR_ADMIN`

Distributor profile, outlet assignment, trade catalogue and order fulfilment.

## Login credentials

| Field | Value |
|---|---|
| Username / email | `distributor.admin@demo.acp.local` |
| Password | Shared local demo password in the root `.demo-credentials.txt` file generated after seeding |
| Web URL | Use the URL printed by `./scripts/start.sh`; the port can vary if another app is using the default. |
| Environment | Disposable local development database only |

Do not use these accounts with real customer, payment, licence or alcohol transaction data. The credential file is local-only and must not be committed or shared.

## Role-specific test cases

| Test ID | Test | Expected result |
|---|---|---|
| DISTRIBUTOR_ADMIN-TC-01 | Open the dedicated Distributor Portal and verify distributor organisation context. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| DISTRIBUTOR_ADMIN-TC-02 | Inspect distributor profile and confirm verification remains PENDING. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| DISTRIBUTOR_ADMIN-TC-03 | Inspect the pending assignment request for Demo Retail Outlet; do not treat it as an active dispatch entitlement while KYC is PENDING. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| DISTRIBUTOR_ADMIN-TC-04 | Open trade catalogue and inspect DEMO-TRADE-WATER. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| DISTRIBUTOR_ADMIN-TC-05 | Open DEMO-TRADE-0001 and inspect submitted trade order lines. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| DISTRIBUTOR_ADMIN-TC-06 | Open distributor order DEMO-DIST-0001 and inspect status. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| DISTRIBUTOR_ADMIN-TC-07 | Exercise accept/process/dispatch/delivery evidence using a newly created demo order if supported. | The action is accepted only when the workflow preconditions and role grant are satisfied; the new state is visible after refresh and audit evidence is retained where required. |
| DISTRIBUTOR_ADMIN-TC-08 | Inspect shortage/return/dispute evidence workflows. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| DISTRIBUTOR_ADMIN-TC-09 | Confirm dispatch evidence does not create AP, GL, settlement or inventory posting automatically. | The action is accepted only when the workflow preconditions and role grant are satisfied; the new state is visible after refresh and audit evidence is retained where required. |

## Cross-role security checks

- Sign in as `DISTRIBUTOR_ADMIN` and confirm the navigation reflects only this role’s grants.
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
