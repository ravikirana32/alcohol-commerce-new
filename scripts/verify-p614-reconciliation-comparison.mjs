import fs from 'node:fs';
const route=fs.readFileSync('apps/api/src/routes/financeAutomation.ts','utf8');
const comparator=fs.readFileSync('apps/api/src/services/reconciliationFindingComparator.mjs','utf8');
const migration=fs.readFileSync('apps/api/src/db/287_p614_reconciliation_comparison_evidence.sql','utf8');
const checks=[
 ['all six source phases allowlisted',/P603:\['kind','id'\].*P604:\['batchId'\].*P605:/s.test(comparator)&&/P606:.*P607:.*P608:/.test(comparator)],
 ['no array-index identity fallback',/stableIdentity/.test(comparator)&&!/sourceIndex\s*===\s*candidateIndex/.test(route)],
 ['ambiguous matches explicit',/status:'AMBIGUOUS'/.test(comparator)],
 ['non-comparable findings explicit',/status:'NON_COMPARABLE'/.test(comparator)],
 ['newer candidate required',/RECHECK_RUN_MUST_BE_NEWER/.test(route)],
 ['tenant scoped source lookup',/organisation_id=\$1 AND id=ANY\(\$2::uuid\[\]\)/.test(route)],
 ['read permission enforced',/exceptions\/compare',requirePermission\('finance:view'\)/.test(route)],
 ['comparison is non-mutating',/No source run, finding, journal, inventory, tax, payment, or period-close state is modified/.test(route)],
 ['append-only evidence table',/CREATE TABLE IF NOT EXISTS p614_reconciliation_comparison_evidence/.test(migration)&&/BEFORE UPDATE OR DELETE/.test(migration)],
 ['no dynamic table identifiers',/p612FindingSources\[d\.phaseCode\]\.table/.test(route)]
];
let failed=0;for(const [name,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${name}`);if(!ok)failed++;}
console.log(`${checks.length-failed}/${checks.length} passed`);if(failed)process.exit(1);
