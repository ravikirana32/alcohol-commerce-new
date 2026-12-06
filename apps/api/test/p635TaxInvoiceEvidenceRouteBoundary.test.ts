import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
const root = process.cwd();
const route = fs.readFileSync(path.join(root, 'src/routes/taxInvoiceEvidence.ts'), 'utf8');
const migration = fs.readFileSync(path.join(root, 'src/db/297_p635_tax_invoice_regulatory_evidence.sql'), 'utf8');
describe('P635 tax invoice evidence route boundary', () => {
  it('requires authentication, organisation scope and explicit permissions', () => {
    expect(route).toContain('authenticate, requireOrgScope');
    expect(route).toContain("requirePermission('tax:invoice-evidence:create')");
    expect(route).toContain("requirePermission('tax:invoice-evidence:read')");
  });
  it('only registers final source transactions and linked snapshots', () => {
    expect(route).toContain("? 'retail_sales' : 'bar_tickets'");
    expect(route).toContain("? 'COMPLETED' : 'PAID'");
    expect(route).toContain('TAX_SNAPSHOT_LINE_MISMATCH');
    expect(route).toContain('TAX_SNAPSHOT_NOT_FOUND');
  });
  it('stores append-only invoice evidence with deterministic hash and unique numbering', () => {
    expect(route).toContain('taxInvoiceEvidenceHash(evidence)');
    expect(migration).toContain('UNIQUE (organisation_id, invoice_number)');
    expect(migration).toContain('tax_invoice_evidence_immutable');
  });
});
