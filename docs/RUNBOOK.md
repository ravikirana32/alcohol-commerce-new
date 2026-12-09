# Alcohol Commerce Platform — Local Docker Runbook

This guide runs the application on a local Docker Desktop installation. It is for development and disposable testing only, not production.

## Requirements

- Docker Desktop installed and running (macOS or Windows), or Docker Engine with Docker Compose v2 (Linux).
- Internet access for the initial image build and npm dependency download.
- Available host ports. The generated Docker environment uses API `8081` and web `5174`; a pre-existing `.env` may override them.

## Start the application

Open a terminal in the project root and run:

```bash
./scripts/start.sh
```

In Windows PowerShell:

```powershell
.\scripts\start.ps1
```

The start script checks Docker Compose, creates `.env` with random local secrets if it does not exist, builds the API and web images, starts PostgreSQL and Redis, runs pending database migrations, and waits for API and web health checks. It does not replace an existing `.env`. The API and migration containers use `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, and `PGPASSWORD` on the private Compose network; the password is not embedded in a PostgreSQL URL, so punctuation in a generated password is safe.

### Optional full demo dataset at startup (P643)

The full demo dataset is **OFF by default**. To have `./scripts/start.sh` seed it after migrations and health checks, edit `.env`:

```dotenv
DEMO_SEED_ON_START=true
# Leave empty to generate a strong random local password automatically.
DEMO_SEED_PASSWORD=
```

Run `./scripts/start.sh` again. The seeder creates a retail/bar tenant, a separate brand tenant, a separate distributor tenant, two outlets, 13 role accounts, fictional products/prices, stock/procurement/batches/counts/transfers, a retail receipt and pending return, an open bar tab/tables/peg measures, shifts, CRM/loyalty/privacy examples, a draft promotion, brand/distributor trade examples, supplier invoice/expense/draft payment, chart-of-accounts/open period/report examples and a pending device/offline diagnostic. The seeder is idempotent: if fixture rows are already registered, rerunning it preserves them and refreshes only demo login password hashes. It does not create real licence approvals, statutory tax evidence, live provider payments, posted GL journals, verified partner profiles or trusted device attestations.

A local-only credential file is written to `.demo-credentials.txt` with restrictive permissions and is ignored by Git. All 13 role accounts share the same generated or chosen password. Never commit or share this file. The role-specific test plans are in the [demo-testing index](demo-testing/README.md); every role has a separate guide under [demo-testing roles](demo-testing/roles/). The fixture coverage and intentional exclusions are documented in [data coverage](demo-testing/DATA-COVERAGE.md).

To keep startup fast and seed manually instead, leave `DEMO_SEED_ON_START=false` and run:

```bash
./scripts/demo-data.sh seed
./scripts/demo-data.sh status
```

The manual seed command asks for a password without echoing it. Alternatively, set `DEMO_SEED_PASSWORD` in your local `.env` before running the command.

To remove the registered demo fixture rows and disable demo accounts:

```bash
./scripts/demo-data.sh reset
```

You must type `RESET-DEMO` to confirm. Reset revokes demo login sessions and disables the demo users. It deletes only records created and registered by the P643 seeder, in foreign-key dependency order. If you have created additional application records that reference seeded rows, reset may stop with a foreign-key error rather than force-delete those records; remove or archive those test-created dependencies deliberately, then retry. The reset never runs `docker compose down -v` and never drops the PostgreSQL volume. To recreate the dataset after reset, run `./scripts/demo-data.sh seed` or enable `DEMO_SEED_ON_START=true` and restart.

**Demo safety:** the data is fictional and for local development only. The demo outlets have no verified alcohol licence records. Brand/distributor profiles remain pending, campaign/scheme records remain draft, device trust remains pending and offline events remain review-required. Payments are local cash examples only; AI, live notifications, live provider payment capture, consumer alcohol purchase and offline financial posting remain disabled. HSN/tax values are placeholders, not statutory advice or compliance evidence.

Do not commit, publish, or share `.env`. If startup reports placeholder secrets in an existing file, replace the values for `POSTGRES_PASSWORD`, `JWT_SECRET`, and `BOOTSTRAP_SECRET` with unique local secrets. Never paste secret values into a ticket or chat.

### Optional Razorpay sandbox for bar-tab payments

The local stack is locked to `PAYMENT_LIVE_MODE=false`. To test the initial Razorpay integration, obtain **test-mode** API keys from your Razorpay account and add them to the ignored local `.env` file:

```dotenv
RAZORPAY_KEY_ID=rzp_test_...
RAZORPAY_KEY_SECRET=...
# Optional: used to verify Razorpay webhook evidence
PAYMENT_WEBHOOK_SECRET_RAZORPAY=...
```

Recreate the API container after changing the local environment:

```bash
docker compose up -d --build --force-recreate api
```

The Tables & KOT workspace can then start a Razorpay payment for the full outstanding balance of an existing bar-tab ticket. The API creates the order, validates the checkout signature, fetches the payment status directly from Razorpay, and records only captured payments. Use Razorpay test instruments and confirm capture is enabled on the test account. The tender remains pending settlement reconciliation until matched to provider settlement evidence. This initial integration does not cover retail checkout or provider-side refunds. Never enable live payments or put real credentials/customer data in this local stack.

After startup, use the URLs printed by the script. To see the configured host ports without displaying secrets:

```bash
grep -E '^(API_PORT|WEB_PORT)=' .env
```

The web app is `http://localhost:<WEB_PORT>`. The API is `http://localhost:<API_PORT>`. Health checks:

- `http://localhost:<API_PORT>/api/health/live`
- `http://localhost:<API_PORT>/api/health/ready`

The readiness endpoint also checks the database.

## Docker Desktop services

| Service | Purpose |
|---|---|
| `postgres` | PostgreSQL 16; data is stored in the `postgres_data` Docker volume. |
| `redis` | Redis 7 used by the API. |
| `migrate` | One-shot database migration job run before the API starts. |
| `api` | Backend API, exposed on the configured host API port. |
| `web` | Vite web application, exposed on the configured host web port. |

Ports are bound to loopback (`127.0.0.1`) and the database and Redis ports are not published to the host. The Compose configuration keeps AI, offline sync, consumer discovery, live payments, and live notifications disabled.

## Login accounts and passwords

There are **no built-in default usernames with a shared default password**. The project does not ship demo credentials. The optional local demo seeder creates 13 role accounts across separate retail/bar, brand and distributor organisations. All accounts share the unique password generated or chosen at seed time. Passwords must be 14–128 characters. The password is not printed in terminal logs; the helper writes it to the local-only `.demo-credentials.txt` file with restricted permissions.

Some older phase notes in the [phase-history archive](archive/phase-history/) show sample passwords in their examples. Those are historical examples only; they are not configured automatically and must not be treated as working default credentials.

The current migrated database has these demo login emails:

| Role | Username / email | Password |
|---|---|---|
| Auditor | `auditor@demo.acp.local` | Your chosen `DEMO_SEED_PASSWORD` |
| Bartender | `bartender@demo.acp.local` | Your chosen `DEMO_SEED_PASSWORD` |
| Bar manager | `bar.manager@demo.acp.local` | Your chosen `DEMO_SEED_PASSWORD` |
| Bar owner | `bar.owner@demo.acp.local` | Your chosen `DEMO_SEED_PASSWORD` |
| Brand admin | `brand.admin@demo.acp.local` | Your chosen `DEMO_SEED_PASSWORD` |
| Brand analyst | `brand.analyst@demo.acp.local` | Your chosen `DEMO_SEED_PASSWORD` |
| Cashier | `cashier@demo.acp.local` | Your chosen `DEMO_SEED_PASSWORD` |
| Distributor admin | `distributor.admin@demo.acp.local` | Your chosen `DEMO_SEED_PASSWORD` |
| Platform administrator | `platform.admin@demo.acp.local` | Your chosen `DEMO_SEED_PASSWORD` |
| Outlet manager | `outlet.manager@demo.acp.local` | Your chosen `DEMO_SEED_PASSWORD` |
| Retail manager | `retail.manager@demo.acp.local` | Your chosen `DEMO_SEED_PASSWORD` |
| Retail owner | `retail.owner@demo.acp.local` | Your chosen `DEMO_SEED_PASSWORD` |
| Sales representative | `sales.rep@demo.acp.local` | Your chosen `DEMO_SEED_PASSWORD` |

The seeded account list is database-driven and can change when migrations add roles. Check the current complete list with:

```bash
docker compose exec -T postgres psql -U acp -d acp -Atc \
  "SELECT DISTINCT role_code FROM role_permissions WHERE role_code <> '' ORDER BY role_code"
```

For each role code, the email is its lowercase form with non-alphanumeric runs replaced by dots, followed by `@demo.acp.local`. For example, `FINANCE_MANAGER` becomes `finance.manager@demo.acp.local`.

### Create demo data manually

From macOS/Linux in the project root, run:

```bash
./scripts/demo-data.sh seed
```

The script asks for a shared password without echoing it (unless `DEMO_SEED_PASSWORD` is already set in `.env` or your shell). It then writes `.demo-credentials.txt`. Use the password from that file with any of the 13 emails above. The role-wise test instructions are in `docs/demo-testing/roles/`.

The seeder creates three demo organisations and two demo outlets, not one shared organisation: retail/bar operator, brand and distributor. It creates fixture records across catalogue/pricing, stock/procurement, retail checkout, bar tabs, shifts, CRM/loyalty/privacy, promotions, reporting, trade/brand/distributor, AP/finance setup, device and offline review. See `docs/demo-testing/DATA-COVERAGE.md` for exactly what is and is not seeded.

Seeding is idempotent on subsequent runs: existing registered fixture records are preserved; only demo login password hashes are refreshed. To rebuild the dataset, use the explicit reset workflow below first.

## Everyday Docker commands

Run commands from the project root:

```bash
# See service status and health
docker compose ps

# Follow logs
docker compose logs -f --tail=150

# Inspect service logs
docker compose logs --tail=200 postgres redis migrate api web

# Rebuild and restart
docker compose up -d --build

# Stop containers; preserve PostgreSQL data
docker compose down
```

## Bootstrap a non-demo administrator

The API also has a one-time platform-admin bootstrap endpoint, but it does not create demo role accounts or automatically configure an outlet. Follow the authentication instructions in [`docs/P03-AUTHENTICATION.md`](./P03-AUTHENTICATION.md) and use only the local `BOOTSTRAP_SECRET` from `.env`. Treat it as a secret and do not place it in source control.

## Troubleshooting

```bash
docker compose ps
docker compose logs --tail=200 postgres redis migrate api web
docker compose build --no-cache api web
docker compose up -d
```

- **A port is busy:** change the host `API_PORT` or `WEB_PORT` in `.env`, then restart.
- **Migration failed:** run `docker compose logs --no-color --tail=300 migrate`. P598 logs the exact migration filename and PostgreSQL code/detail/hint where available. The API intentionally waits for successful migrations. Do not delete migration history or run `docker compose down -v` to work around a failure.
- **API is unhealthy:** check PostgreSQL and Redis health before restarting.
- **Cannot log in:** confirm demo seeding succeeded and use the exact password entered at seed time.
- **First build takes time:** Docker must download base images and install dependencies.

## Database data and cleanup

`docker compose down` stops containers but preserves the named PostgreSQL volume. **Do not use `docker compose down -v` unless you intend to permanently delete the local database and all its data.** Back up any data you need before restoring, resetting, or removing volumes.

This local environment is not production-ready. Do not put real customer, payment, licence, or alcohol transaction data into it, and do not enable live integrations for local testing.

## P643 role-based demo test pack

See [`docs/demo-testing/README.md`](./demo-testing/README.md) for all 13 login identities and role-specific test guides. Record actual execution results in each guide; all included cases start as NOT RUN.

## Documentation files

Historical phase records and cumulative gap-register snapshots are collected in the [phase-history archive](archive/phase-history/). The current documentation index is [README.md](README.md).

Delivery and phase manifest files remain in [manifests](../manifests/). Verification, release-gate, and audit JSON files remain in [reports](../reports/). The root `package.json` remains in place because npm workspaces and Docker builds require it.


## P598 automated test commands

Install dependencies from the lockfile:

```bash
npm ci
```

Run API unit/contract tests:

```bash
npm run test:api
```

Run web browser tests (Playwright starts the Vite web server):

```bash
npx playwright install chromium
npm run test:web
```

Run API and web suites sequentially:

```bash
npm run test:all
```

Run guarded PostgreSQL bar-tab integration tests against a disposable loopback database whose database name contains `test`:

```bash
npm run test:api:db
```

Run P598 source/migration preflight checks:

```bash
npm run verify:p598
```

The mocked browser tests validate client behaviour and request contracts; they do not prove browser-to-live-PostgreSQL acceptance. That remains a later P611 acceptance gate.

## P601 — Financial journal reversal workflow

- Apply migration 275 using the normal migration runner after taking a verified backup.
- Run `npm run verify:p601` and `npm run test:api:p601`.
- Validate requester/reviewer separation with two distinct finance users; the requester must not approve or reject their own request.
- Confirm the original posted journal and its lines remain unchanged and the new reversal journal has every debit/credit swapped.
- Confirm cross-tenant requests return not found and non-approvers are denied.
- Do not enable production use until PostgreSQL upgrade/clean-install, authenticated API, concurrency and finance UAT evidence is recorded.

## P633 payment orchestration controls

P633 requires a client `Idempotency-Key` for tender allocation registration. The key is scoped to the organisation and the normalized request fingerprint is immutable. Retail sale/bar ticket rows are locked before checking remaining payable value. Non-cash tenders cannot be registered as confirmed; verified settlement matching is the confirmation path. Settlement imports require item gross and fee totals to reconcile to the header and exact payload retries are idempotent. Do not enable live provider dispatch from this release; provider sandbox certification, unknown-outcome recovery and P634 GL posting remain outstanding.

## P634 finance and period-close operating note

- Manual GL journal API requests require an `Idempotency-Key`; reuse the same key only for an exact retry of the same payload.
- Do not manually modify posted journal rows. Use the existing maker-checker reversal request/review workflow.
- Running period-close checks does not close the period. It creates a pending request only.
- A different authorized finance reviewer must review and approve the close request. The API rejects self-approval and stale evidence.
- Missing required reconciliation runs, non-zero warnings/blockers, journal drift and unresolved payment/cost exceptions block period close.
- CLOSED/LOCKED periods cannot be reopened by direct status update. No direct database edits or manual status flips are permitted.
- This is not accountant, tax/legal or production approval. Complete P585 release gates and Finance/Tax UAT before deployment.


## P635 — Tax invoice evidence
The Tax & Pricing workspace includes a tax invoice evidence register. Use only after the source transaction is final and each source line has its original tax snapshot. The API rejects missing/mismatched snapshots and enforces organisation/outlet scope. This evidence register is not a statutory invoice renderer or legal compliance certification. Do not enable jurisdictional invoice issuance until Finance and qualified local tax/legal reviewers approve the required fields, numbering and format.

## P636 — governed reporting

- Reports workspace uses existing analytics APIs for operational dashboard panels.
- Governed exports call `POST /api/v1/reports/governance/export-evidence` with `reportCode`, `from`, `to`, and optional organisation-owned `outletId`; result rows are generated server-side and a SHA-256 execution evidence record is persisted.
- Saved reports can be executed through `POST /api/v1/reports/governance/saved/:id/run` only while ACTIVE and within the current organisation.
- Saved schedule metadata is not an active scheduler. Do not promise automatic delivery, retries, timezone/DST behavior or email until a separate worker phase is implemented and accepted.
- Gross POS sales, inventory movement quantities and posted-journal P&L retain the caveats in [P636 implementation](P636-IMPLEMENTATION.md).
- Outstanding items must be retained in [MASTER-OPEN-GAPS-REGISTER.md](MASTER-OPEN-GAPS-REGISTER.md); do not remove earlier phase gaps. Consolidated remediation follows P642.

## P637 — Brand Portal

- Apply migration `298_p637_brand_portal_governance.sql` through the standard migration runner after backup and staging validation.
- Brand users open **Brands** for profile, asset references, campaigns and claims. **Trade Partners** remains the buyer/supplier workflow and includes eligible campaign claim submission.
- Platform reviewers use the platform-authorized review APIs; approval requires a legal/compliance reference.
- Asset registration stores HTTPS/S3 URI metadata only; it does not upload bytes.
- Campaign claims are evidence only. No payable, GL journal, settlement or payout is generated.
- Complete the P637 runtime test plan and close gaps only with evidence. See `MASTER-OPEN-GAPS-REGISTER.md`.

## P638 — Distributor Portal

- Distributors navigation opens the dedicated Distributor Portal; Trade Partners remains separate.
- Migration `306_trade_partner_review_governance.sql` adds the audited profile approval/rejection lifecycle; apply it through the standard migration runner before using the review actions.
- Platform Admins use Trade Partners to review submitted brand/distributor profiles with a reference and note; relationship records are read-only and remain managed by supplier/buyer organisations.
- Partner profile edits return the profile to SUBMITTED for another platform review. New catalogue/order access requires an active organisation with an approved, type-matched profile.
- Distributor profile edits reset verification to PENDING and require separate platform review.
- Platform operations provisions outlet assignments; distributors cannot self-assign.
- Order dispatch creates fulfilment evidence only. Do not treat dispatch as GRN, stock receipt, AP, settlement or GL posting.
- Complete the [P638 test plan](phase-deliveries/P638/TEST-PLAN.md) and close gaps only with runtime and owner acceptance evidence.
