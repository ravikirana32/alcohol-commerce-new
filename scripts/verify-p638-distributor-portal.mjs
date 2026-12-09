import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=process.cwd();
const read=(p)=>fs.readFileSync(path.join(root,p),'utf8');
const route=read('apps/api/src/routes/distributorPortal.ts');
const migration=read('apps/api/src/db/299_p638_distributor_portal_governance.sql');
const app=read('apps/api/src/app.ts');
const web=read('apps/web/src/components/DistributorPortalWorkspace.tsx');
const platformWeb=read('apps/web/src/components/PlatformDistributorWorkspace.tsx');
const appWeb=read('apps/web/src/App.tsx');
const ecosystem=read('apps/api/src/routes/ecosystem.ts');
const gaps=read('docs/MASTER-OPEN-GAPS-REGISTER.md');
const matrix=JSON.parse(read('docs/MASTER-FEATURE-TRACEABILITY-MATRIX.json'));
const platformBrowser=read('tests/frontend/platform-distributor-oversight.spec.ts');
const checks=[
 ['migration 299 exists and is non-empty',migration.trim().length>100],
 ['distributor router is mounted',app.includes('distributorPortalRouter')],
 ['router uses authentication and organisation scope',route.includes('authenticate, requireOrgScope')],
 ['profile reads require distributor read permission',route.includes("requirePermission('distributor:read')")],
 ['profile writes require distributor manage permission',route.includes("requirePermission('distributor:manage')")],
 ['self-service is restricted to active distributor organisations',route.includes("organisation_type='DISTRIBUTOR' AND status='ACTIVE'")],
 ['profile edits reset verification to pending',route.includes("verification_status='PENDING'")],
 ['platform review has dedicated permission',route.includes("requirePermission('distributor:review')")],
 ['review requires explicit reference and note',route.includes('reviewReference')&&route.includes('reviewNote')],
 ['review decision is constrained',route.includes("decision: z.enum(['VERIFIED','REJECTED'])")],
 ['profile review evidence is persisted',migration.includes('distributor_profile_reviews')],
 ['audit evidence is persisted',migration.includes('distributor_portal_audit_events')],
 ['review and audit evidence is append-only',migration.includes('prevent_p638_distributor_evidence_mutation')],
 ['platform directory exposes verified profile and assignment counts',route.includes('active_assignments')&&route.includes('/platform/distributor-portal')],
 ['platform assignment reads restrict active buyer outlets',route.includes("buyer.organisation_type IN ('RETAILER','BAR_OPERATOR')")&&route.includes('organisation_type=\'DISTRIBUTOR\'' )],
 ['assignment revocation is platform-only and auditable',route.includes('OUTLET_ASSIGNMENT_REVOKED')&&route.includes('ASSIGNMENT_NOT_ACTIVE')],
 ['outlet assignments are scoped to distributor organisation',route.includes('a.distributor_org_id=$1')],
 ['order history is scoped to supplier organisation',route.includes('t.supplier_organisation_id=$1')],
 ['dashboard exposes assignment relationship and order counts',route.includes('assignments: assignments.rows[0]')&&route.includes('relationships: relationships.rows[0]')&&route.includes('orders: orders.rows[0]')],
 ['assignment provisioning checks platform admin',ecosystem.includes('req.auth!.isPlatformAdmin')],
 ['assignment provisioning validates verified distributor and active retailer/bar outlet',ecosystem.includes("organisation_type='DISTRIBUTOR' AND status='ACTIVE'")&&ecosystem.includes("buyer.organisation_type IN ('RETAILER','BAR_OPERATOR')")&&ecosystem.includes("verification_status='VERIFIED'")],
 ['assignment provisioning records actor and audit',ecosystem.includes('assigned_by')&&ecosystem.includes('OUTLET_ASSIGNED')],
 ['platform UI supports profile review and assignment lifecycle',platformWeb.includes('Manage outlets')&&platformWeb.includes('Assign outlet')&&platformWeb.includes('Confirm revocation')],
 ['Platform Admin browser test covers verification and assignment lifecycle',platformBrowser.includes('Confirm verification')&&platformBrowser.includes('Confirm revocation')],
 ['dedicated distributor UI is mounted in navigation',appWeb.includes('DistributorPortalWorkspace')&&appWeb.includes("active === 'Distributors'")],
 ['UI displays profile, assignments and orders',web.includes('Distributor identity & verification')&&web.includes('Assigned outlet network')&&web.includes('Trade orders & fulfilment')],
 ['dispatch writes fulfilment evidence',web.includes("eventType:'DISPATCH_NOTE'")],
 ['no automatic financial or inventory posting in portal route',!/(?:INSERT INTO)\s+(?:accounts_payable|supplier_payments|journal_entries|inventory_receipts)/i.test(route)],
 ['P638 gaps are retained in master register',gaps.includes('## P638 — Distributor Portal and Trade Partner App')],
 ['feature matrix has P638 distributor row',matrix.rows.some(r=>r.id==='DST-638')]
];
for(const [name,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${name}`);if(!ok)process.exitCode=1;}
console.log(`P638 static verification: ${checks.filter(x=>x[1]).length}/${checks.length} passed`);
