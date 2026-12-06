# P611 — Finance Period-Close Workspace

## Implemented
- Added period-close control centre to the existing Finance & Accounting workspace.
- Accounting period selector and P603-P608 latest reconciliation run overview.
- Waiver request form bound to period, phase and exact run.
- Waiver review queue with independent approve/reject actions.
- Close evidence history showing blocker/warning counts, evidence JSON and SHA-256 hash.
- Period close action remains permission guarded and invokes the P610 API gate.
- Added tenant-scoped GET waiver queue API.
- Responsive styles for narrow screens.

## API
- GET `/api/v1/finance/period-close/waivers?status=PENDING` — `finance:view` (status optional)
- Existing P610 waiver request/review and period close evidence endpoints are consumed by the UI.

## Notes
- The UI displays stored latest runs and close attempts; it does not fabricate or execute reconciliation data.
- Missing run is shown as MISSING; P610 currently records missing runs as warnings.
- UI review actions are still subject to API maker-checker and permission enforcement.
