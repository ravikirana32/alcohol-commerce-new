# P636 test plan

## Static and unit
- Verify only allow-listed report codes can execute.
- Verify all report SQL is organisation-scoped and outlet-filtered.
- Verify posted-journal-only P&L and explicit accounting caveat.
- Verify stable report hash changes with report identity, range, outlet or rows.
- Verify report totals are descriptive row summaries, not certified accounting totals.

## API integration (PostgreSQL required)
- Authenticated report execution with valid date ranges and invalid ranges.
- Cross-tenant outlet rejection and cross-tenant saved report rejection.
- Paused/archived saved report execution rejection.
- Tenant isolation for all five report codes.
- Execution evidence row count/hash/totals and no client-row injection.
- Concurrent executions create independent immutable evidence records.
- Report query timeout/error does not create SUCCEEDED evidence.

## Browser E2E
- Open Reports workspace with role permissions.
- Confirm sales, inventory movement and posted-journal P&L panels.
- Generate evidence-backed CSV; verify the run ID is surfaced and downloaded data reflects server response.
- Verify read-only users cannot access report management or disallowed exports.

## Acceptance still required
- Reconcile report values against independently calculated PostgreSQL fixtures.
- Verify query plans/indexes and bounded date windows at realistic data volume.
- Validate timezone/day-boundary semantics for outlets across jurisdictions.
- Implement and test actual scheduled runner, retries, delivery, DST and retention before claiming scheduling.
- Finance, operations and compliance owner review.
