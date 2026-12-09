import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');
const route = read('src/routes/taxPricing.ts');
const migration = read('src/db/305_p645_tax_pricing_governance.sql');

describe('P645 tax and pricing governance route boundary', () => {
  it('audits platform rule-pack changes and requires source-backed, independent lifecycle decisions', () => {
    expect(route).toContain('authenticate, requireOrgScope');
    expect(route).toContain("requirePermission('tax:manage-rules')");
    expect(route).toContain("requirePermission('tax:review-rules')");
    expect(route).toContain("requirePermission('tax:activate-rules')");
    expect(route).toContain('PLATFORM_ADMIN_REQUIRED');
    expect(route).toContain('recordPackAudit');
    expect(route).toContain("notes: z.string().trim().min(8)");
    expect(route).toContain('THIRD_PARTY_ACTIVATION_REQUIRED');
    expect(route).toContain('ACTIVATE_APPROVED_TAX_PACK');
    expect(route).toContain('slabMin');
    expect(route).toContain('slabMax');
  });

  it('keeps tenant profiles, prices, quotes, and evidence bound to an organisation', () => {
    expect(route).toContain('ORGANISATION_REQUIRED');
    expect(route).toContain('WHERE id=$1 AND organisation_id=$2');
    expect(route).toContain('WHERE id=$1 AND organisation_id=$2 AND product_id=$3');
    expect(route).toContain('WHERE p.organisation_id=$1 AND p.outlet_id=$2');
    expect(route).toContain('req.auth!.isPlatformAdmin');
    expect(route).toContain("requirePermission('tax:manage-products')");
    expect(route).toContain("requirePermission('tax:manage-prices')");
    expect(route).toContain("requirePermission('tax:read')");
  });

  it('records reviewer rationale and protects the rule-pack audit trail as append-only', () => {
    expect(migration).toContain('submitted_at TIMESTAMPTZ');
    expect(migration).toContain('review_notes TEXT');
    expect(migration).toContain('BEFORE UPDATE OR DELETE ON tax_rule_pack_audit');
    expect(migration).toContain('p645_reject_tax_rule_audit_mutation');
    expect(route).toContain('TAX_PRODUCT_PROFILE_REVIEWED');
    expect(route).toContain('TAX_OUTLET_PRICE_REVIEWED');
  });

  it('labels quote writes as immutable evidence and limits volume overrides to bar pegs', () => {
    expect(route).toContain('tax_calculation_snapshots');
    expect(route).toContain('tax_calculation_attempts');
    expect(route).toContain('Volume override is only valid for a bar PEG');
    expect(route).toContain('INVALID_PEG_VOLUME');
    expect(route).toContain('measure_type=$5');
  });
});
