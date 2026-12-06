import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const checks = [];
function check(name, condition, detail = '') {
  checks.push({ name, passed: Boolean(condition), detail });
}

const version = read('VERSION').trim();
const rootPkg = JSON.parse(read('package.json'));
const apiPkg = JSON.parse(read('apps/api/package.json'));
const webPkg = JSON.parse(read('apps/web/package.json'));
const lock = JSON.parse(read('package-lock.json'));
const compose = read('docker-compose.yml');
const pool = read('apps/api/src/db/pool.ts');
const migration = read('apps/api/src/db/migrate.ts');
const apiTest = read('apps/api/test/p598PlatformContract.test.ts');
const webTest = read('tests/frontend/p598-session-and-access.spec.ts');

check('single source version is P598 dev', version === '0.598.0-dev' && [rootPkg.version, apiPkg.version, webPkg.version, lock.version, lock.packages?.['']?.version, lock.packages?.['apps/api']?.version, lock.packages?.['apps/web']?.version].every(v => v === version), version);
check('API and migration use discrete PG variables', compose.includes('PGHOST: postgres') && compose.includes('PGPASSWORD: ${POSTGRES_PASSWORD') && !compose.includes('DATABASE_URL: postgresql://acp:${POSTGRES_PASSWORD}'), 'avoids password URI encoding problems');
check('pool supports URL and discrete PG configuration', pool.includes('discreteConfigAvailable') && pool.includes('connectionString ?'), 'DATABASE_URL remains supported');
check('migration runner has advisory lock and failure context', migration.includes('pg_advisory_lock') && migration.includes('[migrate] FAILED') && migration.includes('[migrate] ABORTED at'), 'failure identifies active migration and PostgreSQL diagnostics');
check('API contract tests exist', apiTest.includes('P598 API platform contract') && (apiTest.match(/it\(/g) ?? []).length >= 8, 'health, metadata, request IDs, 404, invalid JSON, headers');
check('web session/access tests exist', webTest.includes('expired stored session') && webTest.includes('cashier navigation') && webTest.includes('sign out cleanly'), 'session expiry, RBAC navigation, logout');
check('test commands are available', Boolean(rootPkg.scripts?.['test:api'] && rootPkg.scripts?.['test:web'] && rootPkg.scripts?.['test:all'] && rootPkg.scripts?.['verify:p598']), 'API, browser and combined test commands');

for (const item of checks) console.log(`${item.passed ? 'PASS' : 'FAIL'} ${item.name}${item.detail ? ` — ${item.detail}` : ''}`);
const failed = checks.filter(item => !item.passed);
console.log(`P598 baseline checks: ${checks.length - failed.length}/${checks.length} passed`);
if (failed.length) process.exit(1);
