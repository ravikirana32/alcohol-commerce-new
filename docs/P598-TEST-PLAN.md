# P598 — API, Web and Integration Test Plan

## Test layers and commands

| Layer | Command | What it proves | Limitation |
|---|---|---|---|
| API unit/contract | `npm run test:api` | API middleware, service rules, request/response contracts | Does not prove every SQL workflow against PostgreSQL |
| Web browser | `npm run test:web` | Browser rendering, role navigation, user interactions, API request payloads | Existing UI workflow tests mostly mock API responses |
| Guarded PostgreSQL integration | `npm run test:api:db` | P586/P586–P597 bar-tab API/database persistence and transaction behaviour | Requires a disposable loopback PostgreSQL database with a name containing `test` |
| Combined API + web | `npm run test:all` | Sequential API and browser regression suites | Still not a single browser-to-live-PostgreSQL acceptance journey |
| Static/migration | `npm run verify:p598` | Version, config, migration-file and source syntax invariants | Does not execute SQL or run app services |

Install dependencies and Chromium first:

```bash
npm ci
npx playwright install chromium
```

## API test case catalogue

| ID | Test case | Expected result |
|---|---|---|
| API-P598-001 | Root service identity/version | HTTP 200; service name and `0.598.0-dev` |
| API-P598-002 | Safety flags absent from environment | AI, offline sync, consumer discovery and live payments false |
| API-P598-003 | Liveness | HTTP 200 without database dependency |
| API-P598-004 | Generated correlation ID | Valid `X-Request-Id` response header |
| API-P598-005 | Caller correlation ID | Valid supplied ID preserved |
| API-P598-006 | Malformed correlation ID | HTTP 400 `INVALID_REQUEST_ID` |
| API-P598-007 | Unknown route | HTTP 404 `NOT_FOUND` and request ID |
| API-P598-008 | Malformed JSON | HTTP 400 `INVALID_JSON`, safe message |
| API-P598-009 | Security headers | `nosniff` and frame protection headers present |
| API-P598-010 | DATABASE_URL environment | Configuration validator accepts URL mode |
| API-P598-011 | Discrete PG environment | Validator accepts PGHOST/PGPORT/PGDATABASE/PGUSER/PGPASSWORD |
| API-P598-012 | Incomplete PG environment | Configuration rejected |
| API-P598-013 | Weak/missing JWT secret | Configuration rejected or marked weak |

Existing API regression areas to retain:

- Health and runtime hardening.
- Authentication, permissions, tenant boundary and outlet access.
- Retail and bar checkout integrity/math.
- Bar tab settlement, retry idempotency, KOT, split, transfer and merge with PostgreSQL.
- Recipe, FEFO, wastage and stock movement idempotency.
- Tax/excise rule validation.
- Razorpay order/signature verification.
- Migration order and source invariants.

## Web browser test case catalogue

| ID | Test case | Expected result |
|---|---|---|
| WEB-P598-001 | Expired stored token | Token removed; login screen restored |
| WEB-P598-002 | Cashier navigation | Retail POS visible; finance and organisation admin hidden |
| WEB-P598-003 | Platform admin login | Authenticated workspace loads |
| WEB-P598-004 | Platform admin logout | Logout request sent; token cleared; login screen restored |
| WEB-P598-005 | Invalid login | Error message shown; login remains available (existing test) |
| WEB-P598-006 | Bar unpaid rounds | Table tab receives separate rounds and idempotency keys (existing test) |
| WEB-P598-007 | Partial/mixed settlement | Retry preserves payload/key and outstanding amount (existing test) |
| WEB-P598-008 | KOT / station workflow | Station-specific routing and ticket actions (existing tests) |
| WEB-P598-009 | Inventory wastage | Idempotency header and movement payload submitted (existing test) |
| WEB-P598-010 | Menu recipe and substitutions | Recipe/modifier request contracts validated (existing tests) |
| WEB-P598-011 | Multi-outlet reconciliation | Selected outlets submitted; no balance mutation asserted in UI response (existing test) |
| WEB-P598-012 | Supplier invoice | Invoice payload references approved PO (existing test) |

## Required failure-path and negative cases to extend in later phases

- API role denial and cross-tenant resource access using a live PostgreSQL fixture.
- Duplicate requests under concurrent execution, including same key/same payload and same key/different payload.
- PostgreSQL unavailable, Redis unavailable, migration checksum mismatch and partial migration failure recovery.
- API 4xx validation errors versus uncertain 5xx/network failures in the UI.
- Browser refresh, expired access token, logout failure, and multiple-tab session behaviour.
- KOT printer/KDS offline, reprint, duplicate print, and device reassignment.
- Payment timeout, duplicate webhook, out-of-order webhook, refund, chargeback and settlement reconciliation.
- Backup restore, deployment rollback, failover and load/soak behaviour.

## Critical integrated journeys reserved for P611

1. Login → retail POS → sale → payment sandbox → receipt → stock ledger → shift close → settlement → GL.
2. Login → bar table → unpaid round → station KOT → second round → split bill → mixed tender → table close → inventory/COGS.
3. PO → approval → partial GRN → batch/FEFO → supplier invoice three-way match → AP/GL.
4. Refund/void approval → provider refund → stock disposition → journal reversal → audit evidence.
5. Tenant A/B negative access matrix across UI, API, exports, jobs and reports.

Every integrated case must capture build/version, migration state, actor, tenant/outlet, test data identifiers, expected/actual result, timestamps and evidence artifact.
