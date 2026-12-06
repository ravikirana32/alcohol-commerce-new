import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();
const sql=fs.readFileSync(path.join(root,'apps/api/src/db/283_p609_reconciliation_governance.sql'),'utf8');
const route=fs.readFileSync(path.join(root,'apps/api/src/routes/financeAutomation.ts'),'utf8');
const checks=[
 ['maker-checker request evidence table',/CREATE TABLE IF NOT EXISTS p609_exception_disposition_requests/i.test(sql)],
 ['immutable decision evidence table',/CREATE TABLE IF NOT EXISTS p609_exception_disposition_decisions/i.test(sql)],
 ['single pending request uniqueness',/uq_p609_pending_disposition/i.test(sql)],
 ['request status constrained to one decision transition',/OLD\.status='PENDING' AND NEW\.status IN \('APPROVED','REJECTED'\)/i.test(sql)],
 ['decision evidence append-only trigger',/BEFORE UPDATE OR DELETE ON p609_exception_disposition_decisions/i.test(sql)],
 ['dashboard includes P603-P608 sources',/P603.*P604.*P605.*P606.*P607.*P608/s.test(route)],
 ['dashboard finance:view guarded',/get\('\/finance\/reconciliation\/dashboard',requirePermission\('finance:view'\)/i.test(route)],
 ['exception register finance:view guarded',/get\('\/finance\/reconciliation\/exceptions',requirePermission\('finance:view'\)/i.test(route)],
 ['disposition request finance:manage guarded',/post\('\/finance\/reconciliation\/exceptions\/dispositions',requirePermission\('finance:manage'\)/i.test(route)],
 ['decision finance:manage guarded',/post\('\/finance\/reconciliation\/exceptions\/dispositions\/:requestId\/decision',requirePermission\('finance:manage'\)/i.test(route)],
 ['maker cannot approve own request',/MAKER_CANNOT_APPROVE_OWN_REQUEST/i.test(route)],
 ['tenant scoped source run lookup',/WHERE organisation_id=\$1 AND id=\$2/i.test(route)]
];
let failed=0;
for(const [name,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${name}`);if(!ok)failed++;}
console.log(`P609 static checks: ${checks.length-failed}/${checks.length} passed`);
if(failed)process.exit(1);
