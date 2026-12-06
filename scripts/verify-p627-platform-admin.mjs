import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=process.cwd(); const read=p=>fs.readFileSync(path.join(root,p),'utf8'); let passed=0;
function check(name,fn){try{fn();passed++;console.log(`PASS ${name}`)}catch(e){console.error(`FAIL ${name}: ${e.message}`);process.exitCode=1}}
const route=read('apps/api/src/routes/platform.ts'); const auth=read('apps/api/src/middleware/authenticate.ts'); const migration=read('apps/api/src/db/290_p627_saas_tenant_lifecycle.sql'); const app=read('apps/api/src/app.ts'); const ui=read('apps/web/src/components/PlatformAdminWorkspace.tsx'); const shell=read('apps/web/src/App.tsx'); const test=read('apps/api/test/p627PlatformAdminRoute.test.ts');
check('platform router enforces authenticated platform permission',()=>{assert.match(route,/platformRouter\.use\(\.\.\.admin/);assert.match(route,/isPlatformAdmin\s*!==\s*true/);assert.match(route,/platform:manage/)});
check('tenant provisioning starts pending and is audited',()=>{assert.match(route,/VALUES\(\$1,\$2,\$3,\$4,'PENDING'\)/);assert.match(route,/TENANT_PROVISIONED/);assert.match(route,/platform_tenant_lifecycle_events/)});
check('tenant lifecycle transitions are constrained',()=>{assert.match(route,/INVALID_TENANT_TRANSITION/);assert.match(route,/CLOSED:\[\]/);assert.match(route,/TENANT_SUSPENDED/)});
check('subscription assignment requires an active plan and records audit',()=>{assert.match(route,/PLAN_NOT_AVAILABLE/);assert.match(route,/SUBSCRIPTION_ASSIGNED/);assert.match(route,/billingCollectionEnabled:false/)});
check('plan catalogue supports limits, entitlements and audited changes',()=>{assert.match(migration,/limits JSONB/);assert.match(migration,/entitlements/);assert.match(route,/SUBSCRIPTION_PLAN_CREATED/);assert.match(route,/SUBSCRIPTION_PLAN_UPDATED/);assert.match(route,/reason:reasonSchema/)});
check('lifecycle event table has tenant and actor foreign keys',()=>{assert.match(migration,/organisation_id UUID NOT NULL REFERENCES organisations/);assert.match(migration,/actor_user_id UUID NOT NULL REFERENCES users/)});
check('non-active tenant status blocks organisation-scoped authentication',()=>{assert.match(auth,/JOIN organisations o ON o\.id = m\.organisation_id/);assert.match(auth,/organisation_status !== 'ACTIVE'/);assert.match(auth,/TENANT_NOT_ACTIVE/)});
check('platform route remains mounted in API',()=>assert.match(app,/app\.use\('\/api\/v1\/platform', platformRouter\)/));
check('platform administration UI is permission-gated in navigation',()=>{assert.match(shell,/'Platform Admin': \['platform:manage'\]/);assert.match(shell,/PlatformAdminWorkspace token=/)});
check('platform UI includes provisioning, status and plan flows',()=>{assert.match(ui,/Provision tenant/);assert.match(ui,/changeStatus/);assert.match(ui,/Create plan/);assert.match(ui,/Initial subscription plan configuration/);assert.match(ui,/assignPlan/)});
check('HTTP tests cover anonymous access denial',()=>{assert.match(test,/requires authentication for tenant directory/);assert.match(test,/does not expose tenant provisioning/)});
console.log(`P627 static verifier: ${passed}/11 passed`);
