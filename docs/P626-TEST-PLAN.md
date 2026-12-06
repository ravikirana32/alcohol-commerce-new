# P626 Test Plan and Results

## Executed checks

| Check | Result | Evidence |
|---|---:|---|
| P626 identity/RBAC static verifier | PASS 9/9 | `node scripts/verify-p626-identity-rbac.mjs` |
| P625 engineering foundation regression | PASS 9/9 | `node scripts/verify-p625-engineering-foundation.mjs` |
| P624 feature matrix regression | PASS 24/24 | `node scripts/verify-p624-feature-matrix.mjs` |
| Historical P600–P623 verifier scripts | PASS 29/29 | All matching `scripts/verify-p6*.mjs` scripts except new P626 verifier |
| TypeScript syntax transpilation | PASS, 318 files / 0 diagnostics | `node scripts/check-typescript-syntax.mjs` |
| SQL migration static verification | PASS, 289 ordered SQL files | `python3 scripts/verify-migrations.py` |

## Not executed / blocked

- Vitest unit/API runtime tests: `node_modules` is absent in root and API workspaces; no dependency installation was completed in this phase.
- PostgreSQL integration: no PostgreSQL CLI/service available in this execution.
- Authenticated API-to-PostgreSQL E2E and Playwright browser E2E: not run.
- Semantic TypeScript typecheck and production build: not run.
- GitHub Actions CI: workflow was not triggered or observed.

## Required runtime matrix

1. Correct user + correct active session -> authenticated.
2. Correct signed token + another user's session ID -> 401.
3. Revoked/expired session -> 401.
4. Disabled user -> 401.
5. Demoted platform administrator using old token -> 401 stale context.
6. Platform administrator token with tenant membership claims -> 401 stale context.
7. Revoked membership using old token -> 403 membership revoked.
8. Changed membership role using old token -> 403 membership revoked; re-login obtains new role.
9. Switch to active second organisation -> new session and correct role.
10. Switch to unrelated organisation -> 403; no session row created.
11. Outlet ID from another organisation -> 404/denied at each outlet-scoped route.
12. User without required permission -> 403.
13. Self-demotion and last-owner protection -> denied.
14. Cross-tenant member, outlet, audit and invitation enumeration -> no data leakage.
15. Concurrent membership revocation and protected request -> no stale privilege accepted after revocation is visible.

Static verification is not runtime acceptance. No production, legal, provider or business approval is implied.
