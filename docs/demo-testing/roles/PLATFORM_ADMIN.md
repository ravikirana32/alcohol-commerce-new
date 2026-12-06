# Platform Administrator — Role Test Guide

**Role code:** `PLATFORM_ADMIN`

Global platform governance; use the seeded account only for local administration.

## Login credentials

| Field | Value |
|---|---|
| Username / email | `platform.admin@demo.acp.local` |
| Password | Shared local demo password in the root `.demo-credentials.txt` file generated after seeding |
| Web URL | Use the URL printed by `./scripts/start.sh`; the port can vary if another app is using the default. |
| Environment | Disposable local development database only |

Do not use these accounts with real customer, payment, licence or alcohol transaction data. The credential file is local-only and must not be committed or shared.

## Role-specific test cases

| Test ID | Test | Expected result |
|---|---|---|
| PLATFORM_ADMIN-TC-01 | Open the platform dashboard and confirm the three demo organisations are visible. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| PLATFORM_ADMIN-TC-02 | Open organisation details and inspect active/inactive lifecycle controls. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| PLATFORM_ADMIN-TC-03 | Review the retail and bar outlet records; verify outlet scope and organisation ownership. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| PLATFORM_ADMIN-TC-04 | Open role/permission administration and inspect the 13 seeded role codes. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| PLATFORM_ADMIN-TC-05 | Review Brand and Distributor profile queues; confirm demo profiles remain PENDING. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| PLATFORM_ADMIN-TC-06 | Open POS Device Fleet; inspect the pending demo device and queued CONFIG_REFRESH command. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| PLATFORM_ADMIN-TC-07 | Open audit/security views and confirm demo data is clearly identifiable. | The workspace loads and displays the expected demo record/state for this role; only assigned organisation/outlet data is returned. |
| PLATFORM_ADMIN-TC-08 | Attempt an action outside the allowed local demo scope; confirm permission and tenant boundaries are enforced. | API returns 403/404; no record, permission or state changes and no cross-tenant data is disclosed. |

## Cross-role security checks

- Sign in as `PLATFORM_ADMIN` and confirm the navigation reflects only this role’s grants.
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
