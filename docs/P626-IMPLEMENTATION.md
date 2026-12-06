# P626 — Identity, Organisation, Outlet and RBAC

**Version:** `0.626.0-dev`  
**Baseline:** P513–P625 cumulative `0.625.0-dev`  
**Scope:** Authentication/session integrity and organisation-context switching; no schema migration.

## Implemented

1. Authentication now validates the signed token's required subject/session/context claim shapes before querying session state.
2. The referenced database session must belong to the JWT subject and its session ID/token ID must match the JWT session claim. A validly signed token cannot borrow another user's session.
3. Platform-admin privilege is read from the current `users.is_platform_admin` database value. A stale JWT privilege bit is rejected; permissions are not granted from stale claims.
4. Existing active membership and role checks remain request-time checks. Role permissions continue to be loaded from `role_permissions` for the active role.
5. Added `POST /auth/switch-organisation`. It accepts only a UUID organisation ID, requires an active membership for the authenticated user, creates a fresh server-side session and returns a new context-bound token. Platform admins are intentionally restricted to platform context.
6. Added unit tests for session-subject binding and negative mismatch cases.
7. Added a deterministic P626 static verifier.

## Security behavior

- Missing/invalid claim shapes return 401.
- A missing, revoked, expired, inactive, or subject-mismatched session returns 401.
- A token whose platform-admin context no longer matches the database account returns `SESSION_CONTEXT_STALE` (401); the user must sign in again.
- A membership/role change invalidates the old organisation context on the next authenticated request.
- Switching to an organisation without an active membership returns 403 and does not create a session.
- The previous session is deliberately not revoked by a successful context switch, allowing a separate tab to retain its context; users can revoke it through logout.

## Not claimed complete

This phase does not establish full IAM acceptance. Outlet-level authorization is still enforced by route/service-specific checks and needs a complete route-by-route authenticated matrix. Password reset, MFA, device/session management UI, invitation delivery, account recovery, and full organisation/outlet browser workflows remain open. Existing organisation/outlet endpoints were not reclassified as complete. No database runtime, authenticated API-to-PostgreSQL, or browser E2E result is claimed.

## Files changed

- `apps/api/src/middleware/authenticate.ts`
- `apps/api/src/middleware/authenticate.test.ts`
- `apps/api/src/routes/auth.ts`
- `scripts/verify-p626-identity-rbac.mjs`
- package version metadata and P626 documentation/status registers.
