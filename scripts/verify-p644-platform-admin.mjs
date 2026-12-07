import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const migration = read('apps/api/src/db/304_p644_platform_admin_completion.sql');
const route = read('apps/api/src/routes/platform.ts');
const errors = read('apps/api/src/app.ts');
const entitlement = read('apps/api/src/middleware/requireEntitlement.ts');
const portals = ['brandPortal', 'distributorPortal', 'tradePortal']
  .map((name) => read(`apps/api/src/routes/${name}.ts`))
  .join('\n');
const workspace = read('apps/web/src/components/PlatformAdminAdvancedControls.tsx');
let passed = 0;

function check(name, assertion) {
  try {
    assertion();
    passed += 1;
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}: ${error.message}`);
    process.exitCode = 1;
  }
}

check('migration defines transactional quota checks for every supported resource', () => {
  for (const key of ['outlets', 'members', 'products', 'product_variants']) assert.ok(migration.includes(`'${key}'`));
  assert.match(migration, /pg_advisory_xact_lock/);
  for (const table of ['outlets', 'organisation_memberships', 'organisation_invitations', 'products', 'product_variants']) {
    assert.match(migration, new RegExp(`trg_plan_limit_${table === 'organisation_memberships' ? 'memberships' : table === 'organisation_invitations' ? 'invitations' : table === 'product_variants' ? 'variants' : table}`));
  }
});

check('quota failures have a stable HTTP conflict response', () => {
  assert.match(migration, /MESSAGE = 'PLAN_LIMIT_EXCEEDED'/);
  assert.match(errors, /candidate\?\.code === 'P0001'/);
  assert.match(errors, /code: 'PLAN_LIMIT_EXCEEDED'/);
});

check('plan configuration rejects unsupported limits and entitlements', () => {
  assert.match(route, /Supported limit keys: outlets, members, products, product_variants/);
  assert.match(route, /Supported entitlement keys: brand_portal, distributor_portal, trade_portal/);
});

check('portal entitlement gates preserve absent keys and platform administration', () => {
  assert.match(entitlement, /req\.auth\?\.isPlatformAdmin/);
  assert.match(entitlement, /result\.rows\[0\]\?\.entitlement === false/);
  for (const code of ['brand_portal', 'distributor_portal', 'trade_portal']) assert.ok(portals.includes(`requireEntitlement('${code}')`));
});

check('manual billing and internal support workflows are backed by routes and migration tables', () => {
  for (const table of ['platform_manual_payment_evidence', 'platform_support_cases', 'platform_support_case_notes']) assert.ok(migration.includes(`CREATE TABLE IF NOT EXISTS ${table}`));
  for (const path of ['/payment-evidence', '/support-cases', '/invoices', '/subscriptions']) assert.ok(route.includes(path));
  assert.match(route, /No payment was initiated/);
});

check('Platform Admin UI exposes member, billing, lifecycle and support controls', () => {
  for (const text of ['Tenant members', 'Subscription lifecycle', 'Manual invoices', 'Manual billing review', 'Internal support cases', 'Record external transfer evidence']) {
    assert.ok(workspace.includes(text), `Missing UI: ${text}`);
  }
  assert.match(workspace, /No tenant impersonation/);
});

console.log(`P644 Platform Admin verifier: ${passed}/6 passed`);
