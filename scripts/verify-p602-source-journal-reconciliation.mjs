import fs from 'node:fs';
import assert from 'node:assert/strict';
const migration=fs.readFileSync('apps/api/src/db/276_p602_source_journal_reconciliation.sql','utf8');
const route=fs.readFileSync('apps/api/src/routes/financeAutomation.ts','utf8');
const policy=fs.readFileSync('apps/api/src/services/p602ReconciliationPolicy.ts','utf8');
const checks=[
 ['durable reconciliation run table',/CREATE TABLE IF NOT EXISTS p602_reconciliation_runs/.test(migration)],
 ['append-only run evidence trigger',/BEFORE UPDATE OR DELETE ON p602_reconciliation_runs/.test(migration)],
 ['tenant-scoped source posting query',/WHERE sp\.organisation_id=\$1 AND sp\.status='POSTED'/.test(route)],
 ['missing journal detection',/JOURNAL_MISSING/.test(route)&&/JOURNAL_MISSING/.test(policy)],
 ['unposted journal detection',/JOURNAL_NOT_POSTED/.test(route)],
 ['integer-paisa balance comparison',/Math\.round\(debit\*100\)!==Math\.round\(credit\*100\)/.test(route)],
 ['run creation API permission guarded',/post\('\/finance\/reconciliation\/source-journals\/run',requirePermission\('finance:manage'\)/.test(route)],
 ['run listing API permission guarded',/get\('\/finance\/reconciliation\/source-journals\/runs',requirePermission\('finance:view'\)/.test(route)],
 ['run detail API tenant scoped',/WHERE organisation_id=\$1 AND id=\$2/.test(route)],
 ['root gap register updated',fs.readFileSync('docs/GAP-REGISTER.md','utf8').includes('P602')],
 ['root future roadmap updated',fs.readFileSync('docs/FUTURE-FIX-ROADMAP.md','utf8').includes('P602')],
];
for(const [name,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${name}`);assert.ok(ok,name);}
console.log(`P602 static verification: ${checks.length}/${checks.length} PASS`);
