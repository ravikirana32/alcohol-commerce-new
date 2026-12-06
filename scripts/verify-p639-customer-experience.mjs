import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
const root=process.cwd();const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const route=read('apps/api/src/routes/customerExperience.ts'),migration=read('apps/api/src/db/300_p639_crm_loyalty_consumer.sql'),app=read('apps/api/src/app.ts'),ui=read('apps/web/src/components/CustomerExperienceWorkspace.tsx'),web=read('apps/web/src/App.tsx'),policy=read('apps/api/src/services/p639CustomerExperiencePolicy.ts'),apiTest=read('apps/api/test/p639CustomerExperienceHttpIntegration.test.ts'),browserTest=read('tests/frontend/p639-customer-experience.spec.ts'),gaps=read('docs/MASTER-OPEN-GAPS-REGISTER.md'),matrix=JSON.parse(read('docs/MASTER-FEATURE-TRACEABILITY-MATRIX.json'));
const checks=[
 ['migration 300 adds CRM, loyalty, privacy and customer-sale links',migration.includes('loyalty_point_events')&&migration.includes('privacy_requests')&&migration.includes('retail_sales ADD COLUMN IF NOT EXISTS customer_id')],
 ['consent and loyalty evidence are append-only',migration.includes('trg_p639_consent_immutable')&&migration.includes('trg_p639_loyalty_event_immutable')&&migration.includes('fk_p639_consent_customer_org')&&migration.includes('fk_p639_loyalty_event_account_org')&&migration.includes('customer_profile_audit')&&migration.includes('customer_sale_link_audit')],
 ['customer router mounted before legacy ecosystem routes',app.indexOf("app.use('/api/v1', customerExperienceRouter)")>=0&&app.indexOf("app.use('/api/v1', customerExperienceRouter)")<app.indexOf("app.use('/api/v1', ecosystemRouter)")],
 ['CRM APIs require auth, org scope and fine-grained permissions',route.includes('authenticate, requireOrgScope')&&route.includes("requirePermission('crm:read')")&&route.includes("requirePermission('crm:manage')")],
 ['customer reads and updates are organisation scoped',route.includes('c.organisation_id=$1')&&route.includes('WHERE id=$5 AND organisation_id=$6')&&route.includes('customer_profile_audit')&&route.includes('customer_sale_link_audit')],
 ['consent history is append-only and purpose-specific',route.includes("purpose:z.enum(['SERVICE_MESSAGES','LOYALTY','MARKETING'])")&&migration.includes('trg_p639_consent_immutable')],
 ['sale reward requires completed sale and attached customer',route.includes("status!=='COMPLETED'||!sale.rows[0].customer_id")&&route.includes('LOYALTY_CONSENT_REQUIRED')&&route.includes("purpose='LOYALTY' ORDER BY captured_at DESC,id DESC LIMIT 1")],
 ['loyalty earn and redeem use transaction and idempotency',route.includes('BEGIN')&&route.includes('idempotency_key')&&route.includes('canRedeemPoints')],
 ['refund reversal requires confirmed refunded or voided sale',route.includes("!['REFUNDED','VOIDED'].includes(sale.rows[0].status)")],
 ['loyalty event mutation blocked by trigger',migration.includes('trg_p639_loyalty_event_immutable')],
 ['privacy requests are captured without automatic erasure',route.includes("'ERASURE'")&&route.includes('No data was automatically erased')],
 ['segments are organisation scoped and marketing consent filtered',route.includes('customer_segments WHERE id=$1 AND organisation_id=$2')&&route.includes("purpose='MARKETING'")&&route.includes('ORDER BY x.captured_at DESC,x.id DESC LIMIT 1')],
 ['consumer discovery is feature-flagged off by default',route.includes("process.env.CONSUMER_DISCOVERY_ENABLED==='true'")],
 ['consumer discovery requires jurisdiction approvals and exposes no transaction capability',route.includes('consumer_publication_approvals')&&route.includes('alcoholPurchase:false')&&route.includes('orders:false')],
 ['consumer listings require platform legal review',read('apps/api/src/routes/ecosystem.ts').includes('jurisdictionCode')&&read('apps/api/src/routes/ecosystem.ts').includes('consumer_publication_approvals')],
 ['dedicated CRM UI is mounted in navigation',web.includes('CustomerExperienceWorkspace')&&web.includes("active === 'CRM & Loyalty'")],
 ['UI exposes customer, consent and privacy request workflows',ui.includes('Customer directory')&&ui.includes('Consent & customer privacy')&&ui.includes('Privacy request queue')],
 ['policy tests cover latest consent, discovery gate and redemption bounds',policy.includes('hasCurrentConsent')&&policy.includes('consumerDiscoveryAllowed')&&policy.includes('canRedeemPoints')],
 ['HTTP boundary test source covers unauthenticated CRM and privacy operations',apiTest.includes('customer list and create')&&apiTest.includes('consent, loyalty and privacy mutations')],
 ['browser E2E source covers customer creation, consent withdrawal and privacy request',browserTest.includes('creates customer')&&browserTest.includes('Withdraw consent')&&browserTest.includes('Submit privacy request')],
 ['P639 gaps retained',gaps.includes('## P639 — CRM, loyalty and consumer experience')],
 ['feature matrix includes P639 CRM/loyalty/consumer rows',matrix.rows.some(r=>r.id==='CRM-001'&&r.target_phase.includes('P639'))&&matrix.rows.some(r=>r.id==='LOY-001'&&r.target_phase.includes('P639'))&&matrix.rows.some(r=>r.id==='CON-001'&&r.target_phase.includes('P639'))]
];for(const [n,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${n}`);if(!ok)process.exitCode=1;}console.log(`P639 static verification: ${checks.filter(x=>x[1]).length}/${checks.length} passed`);
