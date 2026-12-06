import fs from 'node:fs';
import assert from 'node:assert/strict';
const migration=fs.readFileSync('apps/api/src/db/277_p603_gl_reconciliation.sql','utf8');
const route=fs.readFileSync('apps/api/src/routes/financeAutomation.ts','utf8');
const policy=fs.readFileSync('apps/api/src/services/p603GlReconciliationPolicy.ts','utf8');
const checks=[
 ['durable GL run table',/CREATE TABLE IF NOT EXISTS p603_gl_reconciliation_runs/.test(migration)],
 ['append-only GL evidence trigger',/BEFORE UPDATE OR DELETE ON p603_gl_reconciliation_runs/.test(migration)],
 ['organisation-scoped journal query',/WHERE j\.organisation_id=\$1 AND j\.journal_date BETWEEN/.test(route)],
 ['period date validation',/periodStart:z\.string\(\)\.date\(\),periodEnd:z\.string\(\)\.date\(\)/.test(route)],
 ['one-paisa journal balance check',/Math\.round\(Number\(r\.debit\)\*100\)!==Math\.round\(Number\(r\.credit\)\*100\)/.test(route)],
 ['draft journal exception',/DRAFT_JOURNAL_IN_PERIOD/.test(route)&&/DRAFT_JOURNAL_IN_PERIOD/.test(policy)],
 ['inactive account activity exception',/INACTIVE_ACCOUNT_HAS_ACTIVITY/.test(route)],
 ['non-postable account activity exception',/NON_POSTABLE_ACCOUNT_HAS_ACTIVITY/.test(route)],
 ['run endpoint permission guarded',/post\('\/finance\/reconciliation\/gl\/run',requirePermission\('finance:manage'\)/.test(route)],
 ['run history tenant scoped',/FROM p603_gl_reconciliation_runs WHERE organisation_id=\$1/.test(route)],
 ['root gap register updated',fs.readFileSync('docs/GAP-REGISTER.md','utf8').includes('P603')],
 ['root future roadmap updated',fs.readFileSync('docs/FUTURE-FIX-ROADMAP.md','utf8').includes('P603')]
];
for(const [name,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${name}`);assert.ok(ok,name);}
console.log(`P603 static verification: ${checks.length}/${checks.length} PASS`);
