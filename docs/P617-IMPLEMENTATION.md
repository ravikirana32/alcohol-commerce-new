# P617 Implementation — Criteria-version-aware reconciliation comparison

## Scope
P617 adds a conservative criteria-version policy to P614/P615 comparison. The API now uses `p617CompareFindings` for both preview and persisted comparison evidence.

## Policy
- Only equal, non-empty source and candidate `criteria_version` values permit identity comparison.
- Missing or different versions return `NON_COMPARABLE` for every source finding.
- No implicit cross-version compatibility is assumed. A future compatibility matrix requires Finance approval and versioned fixtures.
- Equal-version comparisons continue using P616 source-specific stable identity and duplicate detection.

## Fixtures
`tests/fixtures/reconciliation/p617-criteria-version-fixtures.json` is an illustrative contract fixture, not a Finance-approved production fixture. It covers equal, different, missing and blank versions.

## Safety
No reconciliation run, journal, inventory, tax, payment, waiver, exception disposition or period-close state is modified. A comparison result is not a resolution.

## Migration
None. Existing comparison evidence stores the criteria versions in its JSON payload.
