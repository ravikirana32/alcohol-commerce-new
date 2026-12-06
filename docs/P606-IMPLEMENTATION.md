# P606 — Tax payable subledger-to-GL reconciliation

## Scope
P606 adds read-only tax reconciliation evidence for completed retail sales and paid bar tickets. It uses immutable P534 tax calculation snapshots linked from sale lines, P536 source-posting/journal records, the active tax-account mapping, and posted GL lines.

## API
- `POST /api/v1/finance/reconciliation/tax/run` — `finance:manage`
- `GET /api/v1/finance/reconciliation/tax/runs` — `finance:view`
- `GET /api/v1/finance/reconciliation/tax/runs/:runId` — `finance:view`

All reads/writes are scoped to the authenticated organisation. Runs are append-only via database trigger.

## Checks
- Active SALES/REFUND tax account mapping is present and resolves to exactly one account.
- Account is an active, postable LIABILITY account.
- Completed retail and paid bar document header tax equals summed line tax.
- Each tax-bearing line has an immutable tax snapshot; snapshot `result.taxTotal` equals the line tax amount.
- A SALES source-posting record and journal exist; journal is POSTED; source posting tax amount matches line tax.
- Cumulative line tax is compared with the mapped account's posted credit-minus-debit balance.

## Safety
The endpoint is evidence-only. It does not post journals, alter tax snapshots, change mappings, calculate statutory tax, or make payments.

## Known limitations
- Refund tax reversals, voids, procurement/input taxes, offline transactions without snapshots, and other tax sources are not yet represented in the subledger comparison.
- GL balance includes all postings to the mapped account, so excluded source types can create expected variance; do not interpret a clean result as statutory tax clearance until source coverage is complete.
- Only one shared tax payable liability account is supported. Component/jurisdiction mapping is not implemented.
- Current cumulative as-of date only; no historical period snapshot/cutoff support.
- Statutory tax rates, place-of-supply and excise treatment remain subject to legal/CA approval.
