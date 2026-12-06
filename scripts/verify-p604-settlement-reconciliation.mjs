import fs from 'node:fs';
import assert from 'node:assert/strict';
const migration=fs.readFileSync('apps/api/src/db/278_p604_settlement_subledger_reconciliation.sql','utf8');
const route=fs.readFileSync('apps/api/src/routes/financeAutomation.ts','utf8');
const policy=fs.readFileSync('apps/api/src/services/p604SettlementControlPolicy.ts','utf8');
const checks=[
 ['durable settlement run table',/CREATE TABLE IF NOT EXISTS p604_settlement_reconciliation_runs/.test(migration)],
 ['append-only evidence trigger',migration.includes('BEFORE UPDATE OR DELETE\n ON p604_settlement_reconciliation_runs')],
 ['organisation-scoped settlement source',/WHERE b\.organisation_id=\$1/.test(route)],
 ['period date validation',/periodStart:z\.string\(\)\.date\(\),periodEnd:z\.string\(\)\.date\(\)/.test(route)],
 ['source posting missing detection',/SETTLEMENT_SOURCE_POSTING_MISSING/.test(route)&&/SETTLEMENT_SOURCE_POSTING_MISSING/.test(policy)],
 ['mapping and fee mapping checks',/SETTLEMENT_ACCOUNT_MAPPING_MISSING/.test(route)],
 ['integer-paisa amount comparisons',/Math\.round\(Number\(r\.net_amount\)\*100\)/.test(route)&&/Math\.round\(Number\(r\.gross_amount\)\*100\)/.test(route)],
 ['finance-manage execution permission',/post\('\/finance\/reconciliation\/settlements\/run',requirePermission\('finance:manage'\)/.test(route)],
 ['finance-view history permission',/get\('\/finance\/reconciliation\/settlements\/runs',requirePermission\('finance:view'\)/.test(route)],
 ['tenant-scoped run detail',/p604_settlement_reconciliation_runs WHERE organisation_id=\$1 AND id=\$2/.test(route)],
 ['root gap register updated',fs.readFileSync('docs/GAP-REGISTER.md','utf8').includes('P604')],
 ['root roadmap updated',fs.readFileSync('docs/FUTURE-FIX-ROADMAP.md','utf8').includes('P604')]
];
for(const [name,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${name}`);assert.ok(ok,name);}
console.log(`P604 static verification: ${checks.length}/${checks.length} PASS`);
