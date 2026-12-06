import fs from 'node:fs';
const app=fs.readFileSync('apps/web/src/App.tsx','utf8');
const finance=fs.readFileSync('apps/web/src/components/FinanceAutomationWorkspace.tsx','utf8');
const ui=fs.readFileSync('apps/web/src/components/PeriodCloseWorkspace.tsx','utf8');
const api=fs.readFileSync('apps/api/src/routes/financeAutomation.ts','utf8');
const checks=[
 ['period close workspace integrated in finance navigation',/PeriodCloseWorkspace token=\{token\}/.test(finance)],
 ['finance navigation includes period-close permission',/'Finance & Accounting': \[[^\]]*finance:period:close/.test(app)],
 ['period list and selection',/finance\/periods/.test(ui)&&/Accounting period/.test(ui)],
 ['reconciliation phase status cards/table',/P603.*P604.*P605.*P606.*P607.*P608/s.test(ui)],
 ['waiver request form',/Submit waiver request/.test(ui)],
 ['waiver queue and review actions',/Waiver review queue/.test(ui)&&/APPROVED/.test(ui)&&/REJECTED/.test(ui)],
 ['close evidence history and hash display',/Close evidence history/.test(ui)&&/evidence_hash/.test(ui)],
 ['period close action permission guarded',/ActionGuard action="finance\.period\.close"/.test(ui)],
 ['waiver list API tenant scoped',/get\('\/finance\/period-close\/waivers',requirePermission\('finance:view'\)/.test(api)],
 ['waiver review API maker-checker',/WAIVER_MAKER_CANNOT_REVIEW/.test(api)],
 ['close API continues to enforce P610 blockers',/p610Blockers===0/.test(api)],
 ['responsive styles exist',/\.p611-kpis[\s\S]*@media\(max-width:680px\)/.test(fs.readFileSync('apps/web/src/styles.css','utf8'))]
];
let failed=0;for(const [n,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${n}`);if(!ok)failed++;}
console.log(`P611 static checks: ${checks.length-failed}/${checks.length} passed`);if(failed)process.exit(1);
