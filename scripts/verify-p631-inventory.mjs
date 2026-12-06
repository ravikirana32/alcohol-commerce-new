import fs from 'node:fs';
import assert from 'node:assert/strict';
const read = (p) => fs.readFileSync(new URL(p, `file://${process.cwd()}/`), 'utf8');
const ledger = read('apps/api/src/services/inventoryLedger.ts');
const batch = read('apps/api/src/services/inventoryBatchFefo.ts');
const costing = read('apps/api/src/services/inventoryCosting.ts');
const finance = read('apps/api/src/routes/finance.ts');
const migration = read('apps/api/src/db/293_p631_inventory_ledger_costing.sql');
const matrix = read('docs/MASTER-FEATURE-TRACEABILITY-MATRIX.md');
const tests = read('apps/api/src/services/inventoryLedger.test.ts') + read('apps/api/src/services/inventoryCosting.test.ts');
const checks = [
  ['milli-unit quantity precision', /INVENTORY_UNIT_SCALE\s*=\s*1000/.test(ledger) && /three decimal places/.test(ledger)],
  ['negative stock prevention', /next < 0/.test(ledger) && /allowNegative/.test(ledger)],
  ['deterministic FEFO ordering', /expiryDate.*localeCompare/.test(ledger) && /receivedAt\.localeCompare/.test(ledger) && /id\.localeCompare/.test(ledger)],
  ['expired batch exclusion', /expiry_date>=CURRENT_DATE/.test(batch)],
  ['batch quantity precision validation', /toInventoryMilliUnits\(input\.quantityUnits\)/.test(batch)],
  ['aggregate FIFO rounding and detail balancing', /roundedTotal/.test(costing) && /roundedTotal-assigned/.test(costing)],
  ['cost layer scoped conditional update', /remaining_units >= \$1 RETURNING id/.test(costing)],
  ['movement identity retained on cost event', /movement_id,requested_units/.test(costing) && /movement_id UUID REFERENCES stock_movements/.test(migration)],
  ['finance COGS evidence endpoint and disclaimer', /\/finance\/inventory-cogs/.test(finance) && /not a posted general-ledger journal/.test(finance)],
  ['migration FEFO indexes and view', /idx_inventory_batches_fefo/.test(migration) && /p631_inventory_cogs_evidence/.test(migration)],
  ['matrix does not overstate inventory completion', /\| INV-00[1-4] \|[^\n]*`PARTIAL_FLOW`/.test(matrix)],
  ['unit tests cover precision, FEFO, costing and replay', /allocates FEFO/.test(tests) && /rounds aggregate cost once/.test(tests) && /movement identity/.test(tests)],
];
for (const [name, ok] of checks) { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); if (!ok) process.exitCode = 1; }
console.log(`P631 static checks: ${checks.filter(x=>x[1]).length}/${checks.length}`);
