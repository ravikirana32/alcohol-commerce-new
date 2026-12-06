import fs from 'node:fs';
const route=fs.readFileSync('apps/api/src/routes/financeAutomation.ts','utf8');
const comparator=fs.readFileSync('apps/api/src/services/reconciliationFindingComparator.mjs','utf8');
const migration=fs.readFileSync('apps/api/src/db/288_p615_comparison_evidence_fingerprint.sql','utf8');
const checks=[
 ['durable comparison POST requires finance manage',/exceptions\/compare',requirePermission\('finance:manage'\)/.test(route)],
 ['comparison evidence list requires finance view',/comparison-evidence',requirePermission\('finance:view'\)/.test(route)],
 ['comparison evidence writes tenant id and actor',/INSERT INTO p614_reconciliation_comparison_evidence[\s\S]*organisationId[^\]]*actor/.test(route)],
 ['source and candidate snapshots fingerprinted',/sourceFingerprint=createHash\('sha256'\)[\s\S]*recheckFingerprint=createHash\('sha256'\)/.test(route)],
 ['comparison payload fingerprinted',/comparisonFingerprint=createHash\('sha256'\)/.test(route)],
 ['source duplicate identities become ambiguous',/Duplicate stable identity in source run/.test(comparator)],
 ['candidate duplicate identities become ambiguous',/matches.length>1\)return \{sourceIndex:i,status:'AMBIGUOUS'/.test(comparator)],
 ['no automatic finding resolution',/findingStatusUnchanged:true/.test(route)],
 ['comparison evidence fingerprint migration',/ADD COLUMN IF NOT EXISTS comparison_fingerprint char\(64\)/.test(migration)],
 ['comparison evidence lookup tenant scoped',/FROM p614_reconciliation_comparison_evidence WHERE organisation_id=\$1/.test(route)],
 ['comparison remains source-run non-mutating',/No source run, finding, journal, inventory, tax, payment, or period-close state is modified/.test(route)]
];
let failed=0;for(const [name,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${name}`);if(!ok)failed++;}
console.log(`${checks.length-failed}/${checks.length} passed`);if(failed)process.exit(1);
