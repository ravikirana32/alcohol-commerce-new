import fs from 'node:fs';
import assert from 'node:assert/strict';
const root=process.cwd();
const ui=fs.readFileSync(`${root}/apps/web/src/components/PeriodCloseWorkspace.tsx`,'utf8');
const api=fs.readFileSync(`${root}/apps/api/src/routes/financeAutomation.ts`,'utf8');
const checks=[
 ['comparison evidence list remains tenant-scoped and bounded through the paginated P621 endpoint',/FROM p614_reconciliation_comparison_evidence WHERE organisation_id=\$1 ORDER BY compared_at DESC,id DESC LIMIT \$2 OFFSET \$3/.test(api)],
 ['list and verify endpoints require finance:view',/get\('\/finance\/reconciliation\/exceptions\/comparison-evidence',requirePermission\('finance:view'\)/.test(api)&&/get\('\/finance\/reconciliation\/exceptions\/comparison-evidence\/:evidenceId\/verify',requirePermission\('finance:view'\)/.test(api)],
 ['UI loads persisted evidence from API',/comparison-evidence\?limit=\$\{comparisonPageSize\}&offset=\$\{offset\}`,\{headers\}/.test(ui)],
 ['UI exposes integrity status filters',/UNVERIFIED.*VERIFIED.*INTEGRITY_MISMATCH.*LEGACY_UNVERSIONED.*SOURCE_RUN_MISSING.*INVALID_PHASE/.test(ui)],
 ['UI triggers read-only verification endpoint',/comparison-evidence\/\$\{id\}\/verify/.test(ui)],
 ['UI does not label integrity verification as approval or resolution',/not Finance approval, finding resolution, or period-close authorization/.test(ui)],
 ['UI displays policy and fingerprint metadata',/fingerprint_algorithm/.test(ui)&&/comparison_fingerprint/.test(ui)],
 ['UI exposes persisted comparison payload details',/JSON\.stringify\(x\.comparison_payload,null,2\)/.test(ui)],
 ['legacy evidence is explicitly retained and labelled',/Legacy evidence is retained and labelled unversioned/.test(ui)],
 ['verification result is server-sourced before display',/verification:b\.data/.test(ui)]
];
for(const [name,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${name}`);assert.ok(ok,name);}
console.log(`P620 evidence review checks: ${checks.length}/${checks.length} passed`);
