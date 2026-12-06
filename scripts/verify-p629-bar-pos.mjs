import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=process.cwd();
const read=(p)=>fs.readFileSync(path.join(root,p),'utf8');
const lifecycle=read('apps/api/src/services/barKotLifecycle.ts');
const tests=read('apps/api/src/services/barKotLifecycle.test.ts');
const route=read('apps/api/src/routes/barCheckout.ts');
const pkg=JSON.parse(read('package.json'));
const checks=[
 ['KOT transition policy is centralized',lifecycle.includes('resolveBarKotTransition')],
 ['Forward preparation states are ordered',/NEW: \['ACCEPTED'\].*ACCEPTED: \['PREPARING'\].*PREPARING: \['READY'\].*READY: \['SERVED'\]/s.test(lifecycle)],
 ['Same-state retries are idempotent',lifecycle.includes("if (current === requested) return { allowed: true, unchanged: true }")],
 ['KOT cancellation uses approved ticket void workflow',lifecycle.includes("code: 'USE_TICKET_VOID_WORKFLOW'")],
 ['Skipped and backward transitions are rejected',lifecycle.includes("code: 'INVALID_KOT_TRANSITION'")],
 ['KOT route uses shared lifecycle policy',route.includes('resolveBarKotTransition(')],
 ['KOT route returns unchanged success on replay',route.includes('if(transition.unchanged)')&&route.includes('unchanged:true')],
 ['KOT status mutation checks outlet operational access',route.includes("checkOutletOperationalAccess(client,req.auth!.organisationId!,kot.rows[0].outlet_id,'BAR_SERVICE'")],
 ['KOT status mutation retains organisation-scoped row lock',/SELECT \* FROM bar_kot_orders WHERE id=\$1 AND organisation_id=\$2 FOR UPDATE/.test(route)],
 ['KOT transition tests cover success, replay, invalid and cancellation',tests.includes('idempotent success')&&tests.includes('skipped and backwards')&&tests.includes('cancellation')],
 ['P629 verifier is registered',pkg.scripts['verify:p629']==='node scripts/verify-p629-bar-pos.mjs'],
 ['Runtime test command is registered',pkg.scripts['test:api:p629']==='npm run test --workspace @acp/api -- --run src/services/barKotLifecycle.test.ts']
];
let failed=0;
for(const [label,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${label}`);if(!ok)failed++;}
console.log(`P629 static checks: ${checks.length-failed}/${checks.length} passed`);
if(failed)process.exit(1);
