# P635 Implementation Notes

## Existing system reuse
The implementation extends existing P533/P534 tax rule packs, tax product profiles, outlet price books, quote calculation, immutable tax snapshots and P533 excise/licence/dry-day controls. It does not insert statutory rates or activate a jurisdiction pack.

## Invoice evidence API
- `POST /api/v1/tax/invoice-evidence`
- `GET /api/v1/tax/invoice-evidence?outletId=<uuid>`

The create endpoint validates invoice metadata, locks and checks the source transaction, requires `COMPLETED` retail sale or `PAID` bar ticket status, confirms all lines have tax snapshot IDs, checks the exact supplied snapshot set, and confirms snapshot organisation/outlet ownership. It then stores append-only metadata and a deterministic hash. A child link table uses foreign keys to retain each original tax snapshot reference and hash; link rows are append-only as well.

## Regulatory export metadata
`regulatory_export_runs` captures jurisdiction, report code, period, source counts, totals, content hash, preparer, reviewer and export timestamp. A real export renderer, statutory submission adapter and acknowledgement lifecycle are not claimed by this schema.

## Safety
Tax rates remain source-backed and review/activation gated. No claim of tax/excise legal compliance is made. Alcohol sale restrictions remain fail-closed through the existing excise engine. Legal sign-off and jurisdiction-specific acceptance remain separate gates.
