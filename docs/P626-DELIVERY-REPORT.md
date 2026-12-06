# P626 Delivery Report

**Delivered version:** `0.626.0-dev`  
**Baseline:** P513–P625 cumulative `0.625.0-dev`  
**Scope:** Identity/session hardening and active-membership organisation switching.

## Changes

- Bound JWT subject to the owner of the referenced server-side session and matched session/token identifiers.
- Validated required claim shapes before use.
- Read platform-admin privilege from the current database user row and rejected stale or invalid platform context.
- Retained request-time active membership and role validation.
- Added `POST /auth/switch-organisation`, requiring active membership and creating a new server-side session.
- Added session identity negative test source, P626 static verifier, documentation, roadmap/gap updates and version metadata.
- No SQL migration added. Existing business feature statuses were not upgraded.

## Verification

- P626 verifier: 9/9.
- P625 verifier: 9/9.
- P624 matrix verifier: 24/24.
- Historical P600–P623 verifier scripts: 29/29.
- TypeScript syntax transpilation: 318 files, 0 diagnostics.
- SQL migration static verification: 289 ordered files passed.

## Limitations

Vitest runtime tests, PostgreSQL integration, authenticated HTTP-to-database tests, Playwright browser tests, semantic TypeScript typecheck, production build and GitHub Actions execution were not run. Root and API `node_modules` are absent; PostgreSQL service/CLI was unavailable. Static tests do not prove runtime authorization or tenant isolation.

## Release status

IAM feature rows remain `PARTIAL_FLOW`. Password reset/MFA/recovery, full invitation delivery, outlet route matrix, browser workflows and independent security review remain open. All 13 P585 production gates remain `NOT_RUN`; production remains **NO-GO**.
