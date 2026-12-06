import fs from 'node:fs';
import assert from 'node:assert/strict';
const root=process.cwd();
const test=fs.readFileSync(`${root}/apps/api/test/p622ComparisonEvidencePaginationRoute.test.ts`,'utf8');
const route=fs.readFileSync(`${root}/apps/api/src/routes/financeAutomation.ts`,'utf8');
const checks=[
 ['route integration test mounts finance automation router',/financeAutomationRouter/.test(test)&&/app\.use\('\/api\/v1', financeAutomationRouter\)/.test(test)],
 ['permission denial is tested before database access',/requires finance:view/.test(test)&&/PERMISSION_DENIED/.test(test)&&/query\)\.not\.toHaveBeenCalled/.test(test)],
 ['default page size and metadata are tested',/uses default page size/.test(test)&&/limit: 25, offset: 0, total: 31, hasMore: true/.test(test)],
 ['maximum pagination boundaries are tested',/limit=100&offset=1000000/.test(test)],
 ['invalid lower, upper, fractional and negative values are tested',/limit=0/.test(test)&&/limit=101/.test(test)&&/limit=1\.5/.test(test)&&/offset=-1/.test(test)&&/offset=1000001/.test(test)&&/offset=2\.2/.test(test)],
 ['organisation scoping is asserted for list and count queries',/organisation_id=\$1/.test(test)&&/org-b/.test(test)&&/org-c/.test(test)],
 ['tenant id is sourced from authenticated request context',/const organisationId=req\.auth!\.organisationId/.test(route)],
 ['ordering and parameterized bounds are asserted',/ORDER BY compared_at DESC,id DESC LIMIT \$2 OFFSET \$3/.test(test)&&/\['org-a', 7, 14\]/.test(test)],
 ['page-local count and hasMore behaviour are asserted',/hasMore: true/.test(test)&&/total: 0, hasMore: false/.test(test)],
 ['test suite keeps endpoint read-only',/financeAutomationRouter\.get\('\/finance\/reconciliation\/exceptions\/comparison-evidence'/.test(route)&&!test.includes("post(endpoint)")]
];
for(const [name,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${name}`);assert.ok(ok,name);}
console.log(`P622 API test contract checks: ${checks.length}/${checks.length} passed`);
