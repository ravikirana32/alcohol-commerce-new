import fs from 'node:fs';
import assert from 'node:assert/strict';
const test = fs.readFileSync('apps/api/test/p623ComparisonEvidencePostgres.database.test.ts', 'utf8');
const checks = [
  ['database test is explicitly opt-in', /describe\.skipIf\(!databaseUrl\)/.test(test)],
  ['database URL must use loopback PostgreSQL', /localhost/.test(test) && /127\.0\.0\.1/.test(test) && /::1/.test(test) && /postgresql:/.test(test)],
  ['database name must identify a test database', /test\(\$\|_\)/.test(test)],
  ['migration schema and pagination indexes are checked', /information_schema\.columns/.test(test) && /pg_indexes/.test(test)],
  ['two existing organisations are required for tenant tests', /SELECT id FROM organisations ORDER BY id LIMIT 2/.test(test) && /organisationIds\.length < 2/.test(test) && /requires at least two existing organisations/.test(test)],
  ['tenant list and count are queried with organisation predicates', /WHERE organisation_id=\$1/.test(test) && /COUNT\(\*\)::int AS total/.test(test)],
  ['stable timestamp and id ordering with limit and offset is exercised', /ORDER BY compared_at DESC,id DESC LIMIT \$2 OFFSET \$3/.test(test)],
  ['test data is isolated in explicit transactions with rollback', /BEGIN/.test(test) && /ROLLBACK/.test(test)],
  ['append-only update and delete triggers are exercised', /immutable_update/.test(test) && /immutable_delete/.test(test) && /append-only/i.test(test)],
  ['fingerprint uniqueness is checked within but not across organisations', /duplicate_fingerprint/.test(test) && /makeInsert\(orgB\)/.test(test) && /23505/.test(test)]
];
for (const [name, ok] of checks) { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); assert.ok(ok, name); }
console.log(`P623 PostgreSQL test contract checks: ${checks.length}/${checks.length} passed`);
