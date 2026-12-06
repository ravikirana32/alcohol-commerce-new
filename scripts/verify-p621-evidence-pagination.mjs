import fs from 'node:fs';
import assert from 'node:assert/strict';
const root=process.cwd();
const api=fs.readFileSync(`${root}/apps/api/src/routes/financeAutomation.ts`,'utf8');
const ui=fs.readFileSync(`${root}/apps/web/src/components/PeriodCloseWorkspace.tsx`,'utf8');
const checks=[
 ['list endpoint requires finance:view',/get\('\/finance\/reconciliation\/exceptions\/comparison-evidence',requirePermission\('finance:view'\)/.test(api)],
 ['limit defaults to 25 and is capped at 100',/Number\(req\.query\.limit\?\?25\)/.test(api)&&/limit>100/.test(api)],
 ['offset is validated and bounded',/Number\(req\.query\.offset\?\?0\)/.test(api)&&/offset>1000000/.test(api)],
 ['invalid pagination returns explicit 400 code',/status\(400\)\.json\(\{error:\{code:'INVALID_PAGINATION'/.test(api)],
 ['page query is tenant-scoped and parameterized',/WHERE organisation_id=\$1 ORDER BY compared_at DESC,id DESC LIMIT \$2 OFFSET \$3/.test(api)],
 ['total count query is tenant-scoped',/SELECT COUNT\(\*\)::int AS total FROM p614_reconciliation_comparison_evidence WHERE organisation_id=\$1/.test(api)],
 ['response includes stable pagination metadata',/meta:\{limit,offset,total:total\.rows\[0\]\?\.total\?\?0,hasMore:/.test(api)],
 ['UI requests bounded 25-row pages',/comparisonPageSize=25/.test(ui)&&/limit=\$\{comparisonPageSize\}&offset=\$\{offset\}/.test(ui)],
 ['UI exposes previous/next boundary controls',/comparisonPage===0/.test(ui)&&/comparisonPage\+1\)\*comparisonPageSize>=comparisonTotal/.test(ui)],
 ['UI exposes page count and discloses page-local filter',/of \{comparisonTotal\} records · Page filter applies to this page/.test(ui)],
 ['UI exposes refresh loading state',/comparisonLoading\?'Loading…':'Refresh evidence'/.test(ui)],
 ['no write path or migration added by P621',!api.includes('POST \'/finance/reconciliation/exceptions/comparison-evidence')&&!fs.existsSync(`${root}/apps/api/src/db/290_p621_evidence_pagination.sql`)]
];
for(const [name,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${name}`);assert.ok(ok,name);}
console.log(`P621 evidence pagination checks: ${checks.length}/${checks.length} passed`);
