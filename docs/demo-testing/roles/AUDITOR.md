# Auditor — Role Test Guide

**Role code:** `AUDITOR`

Read-only evidence review across assigned organisation/outlets.

## Login credentials

| Field | Value |
|---|---|
| Username / email | `auditor@demo.acp.local` |
| Password | Shared local demo password in the root `.demo-credentials.txt` file generated after seeding |
| Web URL | Use the URL printed by `./scripts/start.sh`; the port can vary if another app is using the default. |
| Environment | Disposable local development database only |

Do not use these accounts with real customer, payment, licence or alcohol transaction data. The credential file is local-only and must not be committed or shared.

## Role-specific test cases

| Test ID | Test | Expected result |
|---|---|---|
| AUDITOR-TC-01 | Open audit and operational evidence views. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| AUDITOR-TC-02 | Inspect the seeded retail sale and associated payment evidence. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| AUDITOR-TC-03 | Inspect inventory movement and purchase order evidence. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| AUDITOR-TC-04 | Inspect shift tender and variance evidence. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| AUDITOR-TC-05 | Inspect brand/distributor profile review status and campaign draft evidence. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| AUDITOR-TC-06 | Inspect offline sync batch and event review status. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| AUDITOR-TC-07 | Inspect device command queue and audit metadata. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| AUDITOR-TC-08 | Attempt to edit, delete, approve or post any record; verify denial. | API returns 403/404; no record, permission or state changes and no cross-tenant data is disclosed. |
| AUDITOR-TC-09 | Confirm all demo evidence is fictional and not statutory/legal certification. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |

## Cross-role security checks

- Sign in as `AUDITOR` and confirm the navigation reflects only this role’s grants.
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
