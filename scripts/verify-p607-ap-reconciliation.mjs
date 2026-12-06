import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();
const sql=fs.readFileSync(path.join(root,'apps/api/src/db/281_p607_ap_reconciliation.sql'),'utf8');
const route=fs.readFileSync(path.join(root,'apps/api/src/routes/financeAutomation.ts'),'utf8');
const checks=[
 ['append-only AP evidence table',/CREATE TABLE IF NOT EXISTS p607_ap_reconciliation_runs/i.test(sql)],
 ['append-only mutation trigger',/BEFORE UPDATE OR DELETE ON p607_ap_reconciliation_runs/i.test(sql)],
 ['tenant-scoped run persistence',/organisation_id,as_of_date,payable_account_id/i.test(route)],
 ['PURCHASE credit mapping',/event_type='PURCHASE' AND m\.is_active=true/i.test(route)],
 ['posted PURCHASE source posting lookup',/source_type='PURCHASE' AND sp\.source_id=\$2/i.test(route)],
 ['posted AP journal amount check',/SUM\(l\.credit-l\.debit\)/i.test(route)],
 ['open and disputed invoice scope',/inv\.status==='OPEN'\|\|inv\.status==='DISPUTED'/i.test(route)],
 ['partial-paid limitation disclosed in findings',/PART_PAID_BALANCE_UNSUPPORTED/i.test(route)],
 ['three-way match and GRN evidence',/INVOICE_THREE_WAY_MATCH_OR_POSTED_GRN_MISSING/i.test(route)],
 ['finance manage permission on run API',/post\('\/finance\/reconciliation\/payables\/run',requirePermission\('finance:manage'\)/i.test(route)],
 ['finance view permission on history/detail',/get\('\/finance\/reconciliation\/payables\/runs',requirePermission\('finance:view'\)/i.test(route)&&/get\('\/finance\/reconciliation\/payables\/runs\/:runId',requirePermission\('finance:view'\)/i.test(route)],
 ['tenant scope on run detail',/WHERE organisation_id=\$1 AND id=\$2/i.test(route)]
];
let failed=0;
for(const [name,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${name}`);if(!ok)failed++;}
console.log(`P607 static checks: ${checks.length-failed}/${checks.length} passed`);
if(failed)process.exit(1);
