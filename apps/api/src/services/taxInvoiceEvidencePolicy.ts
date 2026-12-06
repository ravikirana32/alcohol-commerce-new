import { createHash } from 'node:crypto';

export type TaxInvoiceEvidenceInput = {
  invoiceNumber: string;
  issuedAt: string;
  sellerName: string;
  sellerAddress: string;
  placeOfSupply: string;
  snapshotIds: string[];
  sourceType: 'RETAIL_SALE' | 'BAR_TICKET';
};

export function validateTaxInvoiceEvidence(input: TaxInvoiceEvidenceInput) {
  if (!/^[A-Za-z0-9][A-Za-z0-9./_-]{2,79}$/.test(input.invoiceNumber.trim())) throw new Error('INVALID_INVOICE_NUMBER');
  if (!Number.isFinite(Date.parse(input.issuedAt))) throw new Error('INVALID_ISSUE_DATE');
  if (!input.sellerName.trim() || input.sellerName.trim().length > 200) throw new Error('SELLER_NAME_REQUIRED');
  if (!input.sellerAddress.trim() || input.sellerAddress.trim().length > 1000) throw new Error('SELLER_ADDRESS_REQUIRED');
  if (!/^[A-Z]{2}(?:-[A-Z0-9]{1,3})?$/.test(input.placeOfSupply.trim().toUpperCase())) throw new Error('INVALID_PLACE_OF_SUPPLY');
  if (!input.snapshotIds.length || input.snapshotIds.length > 500 || new Set(input.snapshotIds).size !== input.snapshotIds.length) throw new Error('INVALID_TAX_SNAPSHOT_SET');
  return { ...input, invoiceNumber: input.invoiceNumber.trim(), sellerName: input.sellerName.trim(), sellerAddress: input.sellerAddress.trim(), placeOfSupply: input.placeOfSupply.trim().toUpperCase() };
}

export function taxInvoiceEvidenceHash(value: unknown) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}
