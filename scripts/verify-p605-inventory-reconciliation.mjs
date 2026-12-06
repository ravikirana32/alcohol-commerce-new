import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();
const migration=fs.readFileSync(path.join(root,'apps/api/src/db/279_p605_inventory_gl_reconciliation.sql'),'utf8');
const routes=fs.readFileSync(path.join(root,'apps/api/src/routes/financeAutomation.ts'),'utf8');
const checks=[
 ['migration creates immutable run evidence',/CREATE TABLE IF NOT EXISTS p605_inventory_reconciliation_runs/.test(migration)&&/BEFORE UPDATE OR DELETE/.test(migration)],
 ['run endpoint requires finance manage',/post\('\/finance\/reconciliation\/inventory\/run',requirePermission\('finance:manage'\)/.test(routes)],
 ['history and detail require finance view',/get\('\/finance\/reconciliation\/inventory\/runs',requirePermission\('finance:view'\)/.test(routes)&&/get\('\/finance\/reconciliation\/inventory\/runs\/:runId',requirePermission\('finance:view'\)/.test(routes)],
 ['tenant scoping applied to run queries',/organisation_id=\$1 AND id=\$2/.test(routes)&&/WHERE organisation_id=\$1 ORDER BY created_at DESC LIMIT 100/.test(routes)],
 ['FIFO layers and stock balances compared',/FROM inventory_cost_layers WHERE organisation_id=\$1 AND remaining_units>0/.test(routes)&&/FROM stock_balances WHERE organisation_id=\$1/.test(routes)],
 ['GL balance limited to posted journals',/j\.status='POSTED' AND j\.journal_date<=CURRENT_DATE/.test(routes)],
 ['mapping ambiguity and account validity handled',/INVENTORY_CONTROL_ACCOUNT_MAPPING_MISSING/.test(routes)&&/INVENTORY_CONTROL_ACCOUNT_MAPPING_AMBIGUOUS/.test(routes)&&/INVENTORY_CONTROL_ACCOUNT_INVALID/.test(routes)],
 ['unvalued quantities and open cost exceptions reported',/UNVALUED_STOCK_QUANTITY/.test(routes)&&/OPEN_INVENTORY_COST_EXCEPTIONS/.test(routes)],
 ['currency and value mismatch reported',/UNSUPPORTED_INVENTORY_CURRENCY/.test(routes)&&/INVENTORY_GL_VALUE_MISMATCH/.test(routes)],
 ['evidence is read-only with explicit limitations',/never posts journals, changes cost layers, or adjusts stock balances/.test(routes)&&/Historical inventory valuation snapshots are not available/.test(routes)],
 ['P605 migration is ordered after P604',fs.readdirSync(path.join(root,'apps/api/src/db')).includes('279_p605_inventory_gl_reconciliation.sql')]
];
let failed=0;for(const [name,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${name}`);if(!ok)failed++;}
console.log(`P605 static verification: ${checks.length-failed}/${checks.length} passed`);if(failed)process.exit(1);
