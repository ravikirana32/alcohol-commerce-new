import { describe, expect, it } from 'vitest';
import { taxInvoiceEvidenceHash, validateTaxInvoiceEvidence } from './taxInvoiceEvidencePolicy.js';
const valid = { invoiceNumber: 'KA/INV-001', issuedAt: '2026-11-16T10:00:00.000Z', sellerName: 'Example Retail Pvt Ltd', sellerAddress: 'Bengaluru, Karnataka', placeOfSupply: 'KA', snapshotIds: ['11111111-1111-4111-8111-111111111111'], sourceType: 'RETAIL_SALE' as const };
describe('tax invoice evidence policy', () => {
  it('normalizes invoice identity and place of supply', () => { expect(validateTaxInvoiceEvidence(valid).placeOfSupply).toBe('KA'); });
  it('rejects duplicate or empty tax snapshot references', () => { expect(() => validateTaxInvoiceEvidence({ ...valid, snapshotIds: [valid.snapshotIds[0], valid.snapshotIds[0]] })).toThrow('INVALID_TAX_SNAPSHOT_SET'); });
  it('rejects invalid place of supply', () => { expect(() => validateTaxInvoiceEvidence({ ...valid, placeOfSupply: 'Karnataka' })).toThrow('INVALID_PLACE_OF_SUPPLY'); });
  it('creates deterministic evidence hashes', () => { expect(taxInvoiceEvidenceHash(valid)).toBe(taxInvoiceEvidenceHash(valid)); });
});
