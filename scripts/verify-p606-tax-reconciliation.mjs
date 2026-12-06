import fs from 'node:fs';
const migration=fs.readFileSync('apps/api/src/db/280_p606_tax_payable_reconciliation.sql','utf8');
const route=fs.readFileSync('apps/api/src/routes/financeAutomation.ts','utf8');
const checks=[
 ['append-only tax run table',/CREATE TABLE IF NOT EXISTS p606_tax_reconciliation_runs/.test(migration)],
 ['append-only mutation trigger',/BEFORE UPDATE OR DELETE ON p606_tax_reconciliation_runs/.test(migration)],
 ['finance manage run permission',/post\('\/finance\/reconciliation\/tax\/run',requirePermission\('finance:manage'\)/.test(route)],
 ['finance view history permission',/get\('\/finance\/reconciliation\/tax\/runs',requirePermission\('finance:view'\)/.test(route)],
 ['finance view detail permission',/get\('\/finance\/reconciliation\/tax\/runs\/:runId',requirePermission\('finance:view'\)/.test(route)],
 ['tenant-scoped run history',/p606_tax_reconciliation_runs WHERE organisation_id=\$1 ORDER BY created_at DESC/.test(route)],
 ['tenant-scoped run detail',/p606_tax_reconciliation_runs WHERE organisation_id=\$1 AND id=\$2/.test(route)],
 ['snapshot evidence inspected',/tax_calculation_snapshots t ON t.id=l.tax_snapshot_id/.test(route)],
 ['source posting evidence inspected',/p536_source_postings sp ON sp.organisation_id=\$1 AND sp.source_type='SALES'/.test(route)],
 ['GL tax liability balance inspected',/SUM\(l.credit-l.debit\)/.test(route)],
 ['no automatic journal posting in reconciliation route',!route.slice(route.lastIndexOf('// P606:')).includes('INSERT INTO finance_journals')],
 ['refund limitation disclosed',/refund tax reversals/.test(route)],
];
let failed=0; for(const [name,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${name}`);if(!ok)failed++;}
console.log(`P606 static verification: ${checks.length-failed}/${checks.length} passed`); if(failed)process.exit(1);
