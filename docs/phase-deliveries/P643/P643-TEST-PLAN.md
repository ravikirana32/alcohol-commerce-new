# P643 Test Plan — Demo Seed, Reset and Role Acceptance

## A. Clean setup
1. Extract the P513–P643 cumulative ZIP.
2. Confirm Docker Desktop is running.
3. Keep `.env` local and verify `DEMO_SEED_ON_START=false` for the manual path.
4. Run `./scripts/start.sh` and wait for API and web readiness.
5. Run `./scripts/demo-data.sh seed`; enter a unique local password when prompted.
6. Confirm `.demo-credentials.txt` exists and is not listed by `git status`.
7. Run `./scripts/demo-data.sh status`; record tenant, outlet, role and registry counts.

## B. Idempotency
1. Run `./scripts/demo-data.sh seed` again using the same password.
2. Verify registered fixture row counts do not increase and no duplicate sales/orders/products appear.
3. Verify all demo role accounts still authenticate.
4. Repeat with a different password; verify previous password fails and new password succeeds for each role.

## C. Role acceptance
Run all 13 guides in `docs/demo-testing/roles/` in this order:
1. PLATFORM_ADMIN
2. RETAIL_OWNER, RETAIL_MANAGER, CASHIER, OUTLET_MANAGER
3. BAR_OWNER, BAR_MANAGER, BARTENDER
4. BRAND_ADMIN, BRAND_ANALYST
5. DISTRIBUTOR_ADMIN, SALES_REP
6. AUDITOR

For each case record tester, timestamp, version, role, organisation/outlet, expected result, actual result, screenshot/trace/API evidence, defect ID and reviewer. Do not mark a case PASS based on navigation visibility alone; verify server-side API authorization and persisted state.

## D. Tenant/outlet negative tests
- Attempt to open another organisation's resource by changing the resource ID.
- Attempt to open an unassigned outlet's resource.
- Attempt owner/admin operations with cashier/bartender/analyst/sales-rep roles.
- Verify 403/404 responses and no data disclosure or mutation.

## E. Reset acceptance
1. Record counts for all demo organisations and a separate unrelated tenant sentinel.
2. Run `./scripts/demo-data.sh reset` and type `RESET-DEMO`.
3. Verify registered seed rows are removed, demo sessions are revoked and demo users disabled.
4. Verify unrelated tenant sentinel data remains unchanged.
5. Verify demo users cannot log in after reset.
6. Re-run seed and verify demo users are reactivated and fixtures recreated.
7. Add a disposable application-created child record referencing a seeded parent and repeat reset; expect transaction rollback with no partial deletion, then remove that child and retry.

## F. Safety acceptance
- Verify outlet licences are absent and no alcohol-sale legal approval is implied.
- Verify brand/distributor profiles remain PENDING and campaign/scheme remain DRAFT.
- Verify POS device remains PENDING and offline event remains REVIEW_REQUIRED.
- Verify no provider payment, settlement, GL journal, statutory tax certificate, live notification or offline financial posting is created.
- Verify AI, live payments, outbound dispatch and consumer alcohol purchase remain disabled.

## G. Evidence and sign-off
- All test guides start at NOT RUN.
- Record PASS/FAIL/BLOCKED only after execution.
- Any failed or blocked case creates a tracked defect or an explicit environment blocker.
- Role-owner, security and product reviewer sign-off are required before closing DEMO-643-12.
