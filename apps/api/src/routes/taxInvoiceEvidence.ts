import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { authenticate } from '../middleware/authenticate.js';
import { requirePermission } from '../middleware/requirePermission.js';
import { requireOrgScope } from '../middleware/requireOrgScope.js';
import { taxInvoiceEvidenceHash, validateTaxInvoiceEvidence } from '../services/taxInvoiceEvidencePolicy.js';

export const taxInvoiceEvidenceRouter = Router();
taxInvoiceEvidenceRouter.use(authenticate, requireOrgScope);
const uuid = z.string().uuid();
const org = (req: any) => req.auth!.organisationId;
const fail = (res: any, code: string, status = 400) => res.status(status).json({ error: { code } });

const bodySchema = z.object({
  outletId: uuid,
  sourceType: z.enum(['RETAIL_SALE', 'BAR_TICKET']),
  sourceId: uuid,
  invoiceNumber: z.string().trim().min(3).max(80),
  issuedAt: z.string().datetime(),
  sellerName: z.string().trim().min(1).max(200),
  sellerAddress: z.string().trim().min(1).max(1000),
  sellerGstin: z.string().trim().max(20).optional(),
  buyerName: z.string().trim().max(200).optional(),
  buyerAddress: z.string().trim().max(1000).optional(),
  buyerGstin: z.string().trim().max(20).optional(),
  placeOfSupply: z.string().trim().min(2).max(5),
  snapshotIds: z.array(uuid).min(1).max(500)
});

taxInvoiceEvidenceRouter.post('/tax/invoice-evidence', requirePermission('tax:invoice-evidence:create'), async (req: any, res) => {
  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const d = parsed.data;
  let normalized;
  try { normalized = validateTaxInvoiceEvidence({ invoiceNumber: d.invoiceNumber, issuedAt: d.issuedAt, sellerName: d.sellerName, sellerAddress: d.sellerAddress, placeOfSupply: d.placeOfSupply, snapshotIds: d.snapshotIds, sourceType: d.sourceType }); }
  catch (e: any) { return fail(res, e.message); }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const sourceTable = d.sourceType === 'RETAIL_SALE' ? 'retail_sales' : 'bar_tickets';
    const source = await client.query(`SELECT id,outlet_id,status,grand_total FROM ${sourceTable} WHERE id=$1 AND organisation_id=$2 AND outlet_id=$3 FOR UPDATE`, [d.sourceId, org(req), d.outletId]);
    if (!source.rowCount) { await client.query('ROLLBACK'); return fail(res, 'SOURCE_TRANSACTION_NOT_FOUND', 404); }
    const allowedStatus = d.sourceType === 'RETAIL_SALE' ? 'COMPLETED' : 'PAID';
    if (source.rows[0].status !== allowedStatus) { await client.query('ROLLBACK'); return fail(res, 'SOURCE_TRANSACTION_NOT_FINAL', 409); }
    const lineTable = d.sourceType === 'RETAIL_SALE' ? 'retail_sale_lines' : 'bar_ticket_lines';
    const parentColumn = d.sourceType === 'RETAIL_SALE' ? 'sale_id' : 'ticket_id';
    const linked = await client.query(`SELECT COUNT(*)::int AS total_lines, COUNT(*) FILTER (WHERE tax_snapshot_id IS NULL)::int AS missing_snapshots, COUNT(*) FILTER (WHERE tax_snapshot_id = ANY($2::uuid[]))::int AS selected_lines, COUNT(DISTINCT tax_snapshot_id) FILTER (WHERE tax_snapshot_id = ANY($2::uuid[]))::int AS selected_snapshot_count FROM ${lineTable} WHERE ${parentColumn}=$1`, [d.sourceId, d.snapshotIds]);
    if (!linked.rows[0].total_lines || linked.rows[0].missing_snapshots || linked.rows[0].selected_lines !== linked.rows[0].total_lines || linked.rows[0].selected_snapshot_count !== d.snapshotIds.length || d.snapshotIds.length !== linked.rows[0].total_lines) { await client.query('ROLLBACK'); return fail(res, 'TAX_SNAPSHOT_LINE_MISMATCH', 409); }
    const snapshots = await client.query(`SELECT id,snapshot_hash,snapshot FROM tax_calculation_snapshots WHERE id=ANY($1::uuid[]) AND organisation_id=$2 AND outlet_id=$3 ORDER BY id`, [d.snapshotIds, org(req), d.outletId]);
    if (snapshots.rowCount !== d.snapshotIds.length) { await client.query('ROLLBACK'); return fail(res, 'TAX_SNAPSHOT_NOT_FOUND', 409); }
    const evidence = { ...normalized, outletId: d.outletId, sourceId: d.sourceId, sellerGstin: d.sellerGstin ?? null, buyerName: d.buyerName ?? null, buyerAddress: d.buyerAddress ?? null, buyerGstin: d.buyerGstin ?? null, sourceGrandTotal: source.rows[0].grand_total, snapshots: snapshots.rows.map((x: any) => ({ id: x.id, hash: x.snapshot_hash })) };
    const hash = taxInvoiceEvidenceHash(evidence);
    const inserted = await client.query(`INSERT INTO tax_invoice_evidence(organisation_id,outlet_id,source_type,source_id,invoice_number,issued_at,seller_name,seller_address,seller_gstin,buyer_name,buyer_address,buyer_gstin,place_of_supply,tax_snapshot_ids,evidence,evidence_hash,created_by)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::uuid[],$15::jsonb,$16,$17) RETURNING id,invoice_number,issued_at,evidence_hash,created_at`,
      [org(req),d.outletId,d.sourceType,d.sourceId,normalized.invoiceNumber,d.issuedAt,normalized.sellerName,normalized.sellerAddress,d.sellerGstin??null,d.buyerName??null,d.buyerAddress??null,d.buyerGstin??null,normalized.placeOfSupply,d.snapshotIds,JSON.stringify(evidence),hash,req.auth!.userId]);
    for (const snapshot of snapshots.rows) await client.query('INSERT INTO tax_invoice_evidence_snapshots(invoice_evidence_id,tax_snapshot_id,snapshot_hash) VALUES($1,$2,$3)', [inserted.rows[0].id, snapshot.id, snapshot.snapshot_hash]);
    await client.query('COMMIT');
    return res.status(201).json({ data: inserted.rows[0], note: 'Evidence metadata stored. Confirm statutory invoice requirements and approved format with the relevant authority/adviser.' });
  } catch (e: any) {
    await client.query('ROLLBACK');
    if (e?.code === '23505') return fail(res, 'INVOICE_EVIDENCE_ALREADY_EXISTS', 409);
    throw e;
  } finally { client.release(); }
});

taxInvoiceEvidenceRouter.get('/tax/invoice-evidence', requirePermission('tax:invoice-evidence:read'), async (req: any, res) => {
  const outletId = typeof req.query.outletId === 'string' && uuid.safeParse(req.query.outletId).success ? req.query.outletId : null;
  const result = await pool.query(`SELECT id,outlet_id,source_type,source_id,invoice_number,issued_at,place_of_supply,evidence_hash,created_at FROM tax_invoice_evidence WHERE organisation_id=$1 AND ($2::uuid IS NULL OR outlet_id=$2) ORDER BY issued_at DESC LIMIT 500`, [org(req), outletId]);
  res.json({ data: result.rows });
});
