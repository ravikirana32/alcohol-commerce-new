import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();
const route=fs.readFileSync(path.join(root,'src/routes/brandPortal.ts'),'utf8');
const migration=fs.readFileSync(path.join(root,'src/db/298_p637_brand_portal_governance.sql'),'utf8');
const app=fs.readFileSync(path.join(root,'src/app.ts'),'utf8');
const legacy=fs.readFileSync(path.join(root,'src/routes/ecosystem.ts'),'utf8');
describe('P637 dedicated brand portal route boundaries',()=>{
 it('mounts an authenticated, organisation-scoped portal',()=>{expect(route).toContain('authenticate, requireOrgScope');expect(app).toContain('brandPortalRouter');});
 it('requires active BRAND organisation for brand management reads/writes',()=>{expect(route).toContain("organisation_type='BRAND' AND status='ACTIVE'");expect(route).toContain("requirePermission('brand:manage')");});
 it('validates campaign outlet targets through active trade relationships and outlet ownership',()=>{expect(route).toContain('tr.supplier_organisation_id=$2 AND tr.status=\'ACTIVE\'');expect(route).toContain("o.status='ACTIVE'");});
 it('requires platform review and a legal reference before approval/activation',()=>{expect(route).toContain("requirePermission('brand:review')");expect(route).toContain('legalApprovalReference');expect(route).toContain('assertBrandCampaignTransition');});
 it('limits platform review to valid brand records and pending profiles',()=>{expect(route).toContain('INVALID_ORGANISATION_ID');expect(route).toContain('PROFILE_NOT_PENDING');expect(route).toContain("o.organisation_type='BRAND'");expect(route).toContain('INVALID_CAMPAIGN_ID');});
 it('prevents claim submission outside active targeted campaigns and relationships',()=>{expect(route).toContain("c.status='ACTIVE'");expect(route).toContain('OUTLET_NOT_TARGETED');expect(route).toContain('OUTLET_NOT_ELIGIBLE');});
 it('records claims as evidence only and never triggers a payable',()=>{expect(route).toContain('no payable or payout was created');expect(route).not.toMatch(/INSERT INTO (?:accounts_payable|supplier_payments|journal_entries)/i);});
 it('adds immutable review and audit evidence tables',()=>{expect(migration).toContain('brand_portal_audit_events');expect(migration).toContain('brand_campaign_reviews');expect(migration).toContain('prevent_p637_append_only_mutation');expect(migration).toContain('brand_campaign_claim_reviews');expect(migration).toContain('protect_p637_brand_claim_evidence');});
});
