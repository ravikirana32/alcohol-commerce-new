import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();
const route=fs.readFileSync(path.join(root,'src/routes/distributorPortal.ts'),'utf8');
const migration=fs.readFileSync(path.join(root,'src/db/299_p638_distributor_portal_governance.sql'),'utf8');
const app=fs.readFileSync(path.join(root,'src/app.ts'),'utf8');
const ecosystem=fs.readFileSync(path.join(root,'src/routes/ecosystem.ts'),'utf8');
describe('P638 Distributor Portal route boundaries',()=>{
 it('mounts an authenticated organisation-scoped portal',()=>{expect(route).toContain('authenticate, requireOrgScope');expect(app).toContain('distributorPortalRouter');});
 it('limits self-service profile operations to active distributor organisations',()=>{expect(route).toContain("organisation_type='DISTRIBUTOR' AND status='ACTIVE'");expect(route).toContain("requirePermission('distributor:manage')");});
 it('resets verification after a profile edit and writes audit evidence',()=>{expect(route).toContain("verification_status='PENDING'");expect(route).toContain('PROFILE_SAVED');});
 it('requires separate platform review with reference and note',()=>{expect(route).toContain("requirePermission('distributor:review')");expect(route).toContain("decision: z.enum(['VERIFIED','REJECTED'])");expect(route).toContain('reviewReference');expect(route).toContain('PROFILE_REVIEWED');});
 it('scopes outlets, dashboard and order history to the authenticated distributor',()=>{expect(route).toContain('a.distributor_org_id=$1');expect(route).toContain('t.supplier_organisation_id=$1');});
 it('keeps assignment provisioning platform-only and checks active distributor/outlet',()=>{expect(ecosystem).toContain('req.auth!.isPlatformAdmin');expect(ecosystem).toContain("organisation_type='DISTRIBUTOR' AND status='ACTIVE'");expect(ecosystem).toContain("verification_status='VERIFIED'");expect(ecosystem).toContain("buyer.organisation_type IN ('RETAILER','BAR_OPERATOR')");expect(ecosystem).toContain('OUTLET_ASSIGNED');});
 it('creates append-only distributor review and audit evidence',()=>{expect(migration).toContain('distributor_profile_reviews');expect(migration).toContain('distributor_portal_audit_events');expect(migration).toContain('prevent_p638_distributor_evidence_mutation');});
 it('does not create payables, payouts, inventory receipts or GL postings',()=>{expect(route).not.toMatch(/INSERT INTO (?:accounts_payable|supplier_payments|journal_entries|inventory_receipts)/i);});
});
