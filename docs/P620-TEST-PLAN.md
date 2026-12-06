# P620 Test Plan

1. Static verifier confirms list/verify API permissions and tenant scoping.
2. Confirm the UI loads evidence and renders empty/loading/error states without claiming success prematurely.
3. Confirm each P619 evidence row can be verified and displays the server response.
4. Confirm legacy rows show LEGACY_UNVERSIONED and do not offer a misleading verified state.
5. Confirm status filtering and evidence detail expansion work for all statuses.
6. Confirm detail view exposes fingerprints, policy metadata and the immutable comparison payload.
7. Confirm user-facing copy separates integrity verification from approval/resolution.
8. Runtime acceptance still required: authenticated role tests, cross-tenant IDOR tests, API/database integration, responsive browser/accessibility checks and Finance UAT.
