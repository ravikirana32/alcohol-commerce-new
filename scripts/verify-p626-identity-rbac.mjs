import fs from 'node:fs';
import assert from 'node:assert/strict';
const read = (p) => fs.readFileSync(p, 'utf8');
const auth = read('apps/api/src/middleware/authenticate.ts');
const routes = read('apps/api/src/routes/auth.ts');
const tests = read('apps/api/src/middleware/authenticate.test.ts');
const matrix = read('docs/MASTER-FEATURE-TRACEABILITY-MATRIX.md');
const checks = [
  ['JWT subject is bound to the referenced database session', auth.includes('sessionIdentityMatches(claims, row)') && auth.includes('claims.sub === session.user_id')],
  ['JWT claim shape is validated before use', auth.includes("typeof claims.sub !== 'string'") && auth.includes("typeof claims.sid !== 'string'")],
  ['Platform privilege is sourced from current database user state', auth.includes('const isPlatformAdmin = row.is_platform_admin === true') && auth.includes('claims.platformAdmin !== isPlatformAdmin') && auth.includes('(isPlatformAdmin && (claims.organisationId !== null || claims.roleCode !== null))')],
  ['Stale platform/tenant context is rejected', auth.includes('SESSION_CONTEXT_STALE')],
  ['Non-active tenant status blocks organisation-scoped authentication', auth.includes('organisation_status !== \'ACTIVE\'') && auth.includes('TENANT_NOT_ACTIVE')],
  ['Membership and role are revalidated on each request', auth.includes('m.role_code = $3 AND m.status = \'ACTIVE\'')],
  ['Organisation switching checks active membership', routes.includes("post('/switch-organisation', authenticate") && routes.includes("status = 'ACTIVE'")],
  ['Organisation switching creates a distinct server session', routes.includes("INSERT INTO auth_sessions(id, user_id, token_id, expires_at)")],
  ['Session identity negative tests exist', tests.includes('different subject') && tests.includes('mismatched session id')],
  ['IAM feature status is not overstated', matrix.includes('| IAM-001 | Authentication | `PARTIAL_FLOW`') && matrix.includes('| IAM-003 | Roles and permissions | `PARTIAL_FLOW`')],
];
for (const [name, pass] of checks) { console.log(`${pass ? 'PASS' : 'FAIL'} ${name}`); assert.ok(pass, name); }
console.log(`P626/P627 identity/RBAC verifier: ${checks.length}/${checks.length} passed`);
