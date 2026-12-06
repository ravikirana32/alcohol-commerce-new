import fs from 'node:fs';
const sql=fs.readFileSync('apps/api/src/db/284_p610_period_close_reconciliation_gates.sql','utf8');
const route=fs.readFileSync('apps/api/src/routes/financeAutomation.ts','utf8');
const checks=[
 ['period close waiver table',/CREATE TABLE IF NOT EXISTS p610_period_close_waivers/i.test(sql)],
 ['independent waiver decision evidence',/CREATE TABLE IF NOT EXISTS p610_period_close_waiver_decisions/i.test(sql)],
 ['immutable close evidence with hash',/evidence_hash char\(64\)/i.test(sql)],
 ['waiver request API permission',/post\('\/finance\/period-close\/waivers',requirePermission\('finance:manage'\)/i.test(route)],
 ['waiver reviewer permission',/post\('\/finance\/period-close\/waivers\/:waiverId\/review',requirePermission\('finance:period:close'\)/i.test(route)],
 ['maker cannot review own waiver',/WAIVER_MAKER_CANNOT_REVIEW/i.test(route)],
 ['close evidence API tenant scoped',/get\('\/finance\/periods\/:periodId\/close-evidence',requirePermission\('finance:view'\)/i.test(route)],
 ['period close checks P603-P608',/P603.*P604.*P605.*P606.*P607.*P608/s.test(route)],
 ['pending P609 disposition blocks close',/status='PENDING'[\s\S]*p610Blockers\+\+/i.test(route)],
 ['approved waiver required for existing exception',/count>0&&!waived/i.test(route)],
 ['close blocked by reconciliation blockers',/&&p610Blockers===0/i.test(route)],
 ['evidence hash persisted',/p610EvidenceHash[\s\S]*evidence_hash/i.test(route)]
];
let failed=0;for(const [n,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${n}`);if(!ok)failed++;}
console.log(`P610 static checks: ${checks.length-failed}/${checks.length} passed`);if(failed)process.exit(1);
