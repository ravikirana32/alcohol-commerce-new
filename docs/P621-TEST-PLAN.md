# P621 Test Plan

## Static checks
1. Verify pagination input validation and upper bounds.
2. Verify list and count queries are both organisation-scoped.
3. Verify deterministic ordering and parameterised LIMIT/OFFSET.
4. Verify response metadata includes limit, offset, total and hasMore.
5. Verify `finance:view` remains required.
6. Verify UI page size, previous/next boundaries, refresh/loading states and page-scoped filter disclosure.
7. Verify no migration or mutation endpoint was introduced.
8. Re-run P619/P620 static regression checks and TypeScript syntax scan.

## API integration cases (configured PostgreSQL + authenticated API required)
- Default request returns at most 25 records and correct metadata.
- `limit=1`, `limit=100` accepted; `limit=0`, `limit=101`, decimals, non-numeric and unsafe integers rejected with 400.
- `offset=0`, a middle-page offset, and offset beyond end return correct data and `hasMore`.
- Negative, decimal, non-numeric and >1,000,000 offsets rejected.
- Two organisations with records: caller sees only its own page and count.
- User without `finance:view` receives authorization denial.
- Insert records with equal `compared_at`: stable `id DESC` tie-breaker prevents page overlap/reordering.
- Concurrent inserts between page requests: document expected offset-pagination behaviour; use refresh to return to first page after material data changes.

## Browser/accessibility cases
- Initial load announces/loading state and displays total count.
- Next is disabled on last page; Previous is disabled on first page.
- Refresh keeps current page and refreshes the current slice.
- Status filter applies only to loaded page and that limitation is visible.
- Empty page, API error and zero-record states are understandable.
- Keyboard activation and focus order work for refresh/previous/next.
- Narrow viewport does not hide the controls or total count.

## Not run in this source-only environment
PostgreSQL runtime, authenticated API integration, cross-tenant negative tests, Playwright browser tests, accessibility audit, semantic TypeScript typecheck, production build and Finance UAT.
