# P616 — Reconciliation finding identity fixtures and semantic comparator tests

## Scope
P616 extracts the P614 stable identity comparator into a shared API service module and adds deterministic contract fixtures for P603–P608. The route now calls the same tested implementation.

## Implementation
- `apps/api/src/services/reconciliationFindingComparator.mjs` contains the production comparator; `.d.mts` provides TypeScript declarations.
- `tests/fixtures/reconciliation/p616-finding-identity-fixtures.json` records representative identity shapes and required edge cases for all six source phases.
- `scripts/verify-p616-comparison-fixtures.mjs` exercises the production comparator, not a copied implementation.
- Covers stable matching, reordered candidates, non-identity value changes, absent candidates, duplicate identities in either run, missing/empty identity fields and unknown phases.
- No database migration is required. P614/P615 evidence persistence remains unchanged.

## Safety properties
Comparison is advisory evidence only. It does not update original runs, findings, journals, stock, tax, payment, period-close state, or mark exceptions resolved. `NOT_PRESENT_IN_NEW_RUN` remains a reviewer decision input, not a resolution.
