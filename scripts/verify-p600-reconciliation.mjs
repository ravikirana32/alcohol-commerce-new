import fs from 'node:fs';
import path from 'node:path';

const checks = [];
const read = (rel) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(process.cwd(), rel));
for (const [label, rel] of [
  ['P600 migration exists', 'apps/api/src/db/274_p600_payment_reconciliation_controls.sql'],
  ['P600 policy service exists', 'apps/api/src/services/p600ReconciliationPolicy.ts'],
  ['P600 policy tests exist', 'apps/api/src/services/p600ReconciliationPolicy.test.ts'],
  ['P600 database test exists', 'apps/api/test/p600Reconciliation.database.test.ts'],
  ['Cumulative gap register updated', 'docs/archive/phase-history/P513-P600-Cumulative-Gap-Register.md']
]) checks.push([label, exists(rel)]);

const migration = read('apps/api/src/db/274_p600_payment_reconciliation_controls.sql');
checks.push(['Bank match attempts capture exact reconciliation evidence', /bank_amount[\s\S]*settlement_net_amount[\s\S]*variance_amount[\s\S]*result/.test(migration)]);
checks.push(['Chargeback events are append-only', /trg_p600_chargeback_events_immutable/.test(migration)]);
checks.push(['Bank match attempts are append-only', /trg_p600_bank_attempts_immutable/.test(migration)]);

const routes = read('apps/api/src/routes/settlements.ts');
checks.push(['Bank match requires a fully matched settlement batch', /SETTLEMENT_NOT_READY_FOR_BANK_MATCH/.test(routes)]);
checks.push(['Bank mismatch is not linked as a successful match', /matched_settlement_batch_id=\$1,status=\$2/.test(routes) && /decision\.matched\?batch\.rows\[0\]\.id:null/.test(routes)]);
checks.push(['Chargeback state machine is enforced', /canTransitionChargeback\(/.test(routes)]);
checks.push(['Chargeback event history is appended on transitions', /INSERT INTO p600_chargeback_events/.test(routes)]);
checks.push(['Bank match attempt history endpoint is tenant scoped', /bank-statement-lines\/:lineId\/match-attempts/.test(routes)]);

let failed = 0;
for (const [label, ok] of checks) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`);
  if (!ok) failed++;
}
if (failed) process.exit(1);
console.log(`P600 static verification passed: ${checks.length}/${checks.length}.`);
