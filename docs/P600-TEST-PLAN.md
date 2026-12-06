# P600 API and Web Test Plan

## API policy unit tests
1. Exact bank amount in matching currency is MATCHED.
2. One-paisa amount difference is VARIANCE.
3. Equal numeric amounts with different currency are VARIANCE.
4. OPEN -> EVIDENCE_SUBMITTED is allowed.
5. OPEN -> WON/LOST is rejected.
6. EVIDENCE_SUBMITTED -> WON/LOST is allowed.
7. Terminal chargeback states cannot transition.
8. Evidence is required for EVIDENCE_SUBMITTED, WON and LOST.

## API route acceptance
1. Bank line with no organisation ownership returns 404.
2. Bank line already MATCHED or IGNORED cannot be matched again.
3. Settlement batch not fully MATCHED cannot be bank-confirmed.
4. Settlement batch already linked to another bank line returns 409.
5. Exact amount/currency match returns 200 and sets BANK_CONFIRMED.
6. Amount or currency variance returns 409 and does not claim the settlement batch.
7. VARIANCE line can be retried against a different settlement batch.
8. Match attempts endpoint returns immutable attempt history only for the caller's organisation.
9. Chargeback creation records OPEN event.
10. Duplicate provider case ID returns controlled 409.
11. OPEN -> WON/LOST is rejected.
12. EVIDENCE_SUBMITTED without evidence reference is rejected.
13. EVIDENCE_SUBMITTED -> WON/LOST with evidence is accepted.
14. Terminal state transition is rejected.
15. Chargeback event history is organisation scoped.

## Guarded PostgreSQL integration
Set `P600_RECONCILIATION_TEST_DATABASE_URL` to a disposable loopback database whose name includes `test`, after all migrations have been applied.

```bash
npm run test:api:p600
```

The test checks that both evidence tables exist, both append-only triggers are installed, and bank matching evidence columns are present.

## Web acceptance
P600 changes backend reconciliation and case governance, not the customer-facing checkout UI. Re-run:
- existing login and role navigation tests;
- existing retail refund and bar refund tests;
- finance workspace tests if present in the selected frontend build;
- verify finance role can read history and users without `payments:operate` cannot mutate reconciliation or chargeback status.

## Runtime evidence still required
Vitest, PostgreSQL integration, Playwright, real provider settlement files, bank statement samples and finance owner sign-off must be executed before P600 acceptance.
