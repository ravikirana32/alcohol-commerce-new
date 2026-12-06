import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=process.cwd();const read=p=>fs.readFileSync(path.join(root,p),'utf8');let passed=0;
function check(name,fn){try{fn();passed++;console.log(`PASS ${name}`)}catch(e){console.error(`FAIL ${name}: ${e.message}`);process.exitCode=1}}
const ops=read('apps/api/src/routes/operations.ts');const migration=read('apps/api/src/db/291_p628_retail_shift_binding.sql');const pos=read('apps/web/src/components/POSWorkspace.tsx');const sales=read('apps/web/src/components/RetailSalesWorkspace.tsx');const shift=read('apps/web/src/components/ShiftWorkspace.tsx');const tests=read('apps/api/test/p628RetailShiftBoundary.test.ts');const matrix=read('docs/MASTER-FEATURE-TRACEABILITY-MATRIX.md');
check('retail checkout is bound to a locked open cashier shift',()=>{assert.match(ops,/OPEN_SHIFT_REQUIRED/);assert.match(ops,/status='OPEN' FOR UPDATE/);assert.match(ops,/cashier_shift_id/)});
check('committed idempotent retry is returned before requiring a currently open shift',()=>{assert.ok(ops.indexOf('if(existing.rowCount)')<ops.indexOf('const activeShift='));assert.match(ops,/idempotentReplay:true/)});
check('retail sale stores cashier shift association',()=>{assert.match(ops,/cashier_id,cashier_shift_id/);assert.match(ops,/activeShift\.rows\[0\]\.id/)});
check('cashier shift migration preserves historical sales and indexes new association',()=>{assert.match(migration,/ADD COLUMN IF NOT EXISTS cashier_shift_id UUID REFERENCES outlet_shifts/);assert.match(migration,/WHERE cashier_shift_id IS NOT NULL/)});
check('shift reconciliation prefers explicit sale shift association',()=>{assert.match(ops,/s\.cashier_shift_id=\$4/)});
check('retail POS retains server-priced checkout and same-request retry',()=>{assert.match(pos,/idempotencyKey: id/);assert.match(pos,/Retry same checkout/);assert.match(pos,/active outlet price list/)});
check('retail sales workspace supports partial refund and physical return allocation',()=>{assert.match(sales,/restockAllocations/);assert.match(sales,/remainingRefundable/);assert.match(sales,/physical inspection/)});
check('shift workspace supports open, cash movement and declared cash close',()=>{assert.match(shift,/shifts\/open/);assert.match(shift,/cash-movements/);assert.match(shift,/declaredCash/)});
check('HTTP boundary tests cover unauthenticated retail and shift operations',()=>{assert.match(tests,/retail checkout/);assert.match(tests,/opening a cashier shift/);assert.match(tests,/AUTH_REQUIRED/)});
check('master matrix retains honest partial status and records P628 target',()=>{assert.match(matrix,/RET-001 \| Retail POS checkout \| `PARTIAL_FLOW`/);assert.match(matrix,/RET-004 \| Retail shift\/cash \| `PARTIAL_FLOW`/)});
console.log(`P628 retail POS verifier: ${passed}/10 passed`);
