# P621 — Finance reconciliation evidence pagination and review scalability

## Objective
Remove the fixed 200-row ceiling from the Finance comparison-evidence review surface while keeping every read organisation-scoped, bounded and backward-compatible for callers that only consume `data`.

## Delivered
- Extended `GET /api/v1/finance/reconciliation/exceptions/comparison-evidence` with validated `limit` and `offset` query parameters.
- Default page size is 25; maximum page size is 100; offset is limited to 1,000,000.
- Invalid pagination returns HTTP 400 with `INVALID_PAGINATION`.
- The list query remains constrained by authenticated `organisation_id`, orders deterministically by `compared_at DESC, id DESC`, and uses parameterised LIMIT/OFFSET.
- A separate organisation-scoped count query returns `meta.limit`, `meta.offset`, `meta.total` and `meta.hasMore`.
- Existing `data` response shape is preserved. Existing clients that omit pagination parameters receive the first 25 records.
- Finance Period Close workspace now loads 25 records per page and offers previous/next/refresh controls, loading feedback and total count.
- Integrity status filtering is explicitly scoped to the currently loaded page; the UI says so to avoid implying a global filtered count.
- Verification remains read-only. No evidence, source run, finding, journal, inventory, tax, payment or period-close state is changed.

## API contract
`GET /api/v1/finance/reconciliation/exceptions/comparison-evidence?limit=25&offset=0`

Success:
- `data`: current page of evidence rows (same row shape as P620)
- `meta`: `{ limit, offset, total, hasMore }`

Validation:
- `limit`: integer from 1 through 100
- `offset`: integer from 0 through 1,000,000
- invalid values: HTTP 400, `INVALID_PAGINATION`

## Security and data integrity
- Both page and count queries use the authenticated organisation ID.
- Pagination values are validated as safe integers and passed as SQL parameters.
- No client-supplied organisation identifier is accepted.
- No new mutation endpoint or database migration is introduced.
- Existing `finance:view` permission is retained.

## Verification
- `npm run verify:p621`
- `npm run verify:p620`
- `npm run verify:p619`
- `npm run check:syntax`
- `npm run verify:migrations`

Runtime PostgreSQL, authenticated API, cross-tenant, browser, accessibility, semantic typecheck, production build and Finance UAT remain separate acceptance requirements.
