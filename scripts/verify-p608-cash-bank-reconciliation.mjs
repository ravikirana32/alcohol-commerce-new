import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();
const sql=fs.readFileSync(path.join(root,'apps/api/src/db/282_p608_cash_bank_reconciliation.sql'),'utf8');
const route=fs.readFileSync(path.join(root,'apps/api/src/routes/financeAutomation.ts'),'utf8');
const checks=[
 ['append-only reconciliation evidence table',/CREATE TABLE IF NOT EXISTS p608_cash_bank_reconciliation_runs/i.test(sql)],
 ['append-only mutation trigger',/BEFORE UPDATE OR DELETE ON p608_cash_bank_reconciliation_runs/i.test(sql)],
 ['organisation-scoped closed shift query',/s\.organisation_id=\$1 AND s\.status='CLOSED'/i.test(route)],
 ['declared versus expected cash check',/SHIFT_DECLARED_EXPECTED_CASH_VARIANCE/i.test(route)],
 ['denomination cash count comparison',/SHIFT_DENOMINATION_COUNT_VARIANCE/i.test(route)],
 ['multiple counter ambiguity disclosed',/SHIFT_DENOMINATION_COUNT_AMBIGUOUS/i.test(route)],
 ['bank statement to settlement comparison',/BANK_SETTLEMENT_AMOUNT_OR_CURRENCY_VARIANCE/i.test(route)],
 ['bank settlement confirmation required',/b\.settlement_status!=='BANK_CONFIRMED'/i.test(route)],
 ['unmatched bank lines detected',/BANK_STATEMENT_LINE_UNMATCHED/i.test(route)],
 ['finance manage permission on run API',/post\('\/finance\/reconciliation\/cash-bank\/run',requirePermission\('finance:manage'\)/i.test(route)],
 ['finance view permissions on history/detail',/get\('\/finance\/reconciliation\/cash-bank\/runs',requirePermission\('finance:view'\)/i.test(route)&&/get\('\/finance\/reconciliation\/cash-bank\/runs\/:runId',requirePermission\('finance:view'\)/i.test(route)],
 ['tenant-scoped run detail',/WHERE organisation_id=\$1 AND id=\$2/i.test(route)]
];
let failed=0;
for(const [name,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${name}`);if(!ok)failed++;}
console.log(`P608 static checks: ${checks.length-failed}/${checks.length} passed`);
if(failed)process.exit(1);
