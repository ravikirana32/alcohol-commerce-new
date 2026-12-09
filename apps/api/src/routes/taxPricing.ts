import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { authenticate } from '../middleware/authenticate.js';
import { requirePermission } from '../middleware/requirePermission.js';
import { requireOrgScope } from '../middleware/requireOrgScope.js';
import { calculateTax, sha256, validateTaxChannelMeasure } from '../services/taxEngine.js';

export const taxPricingRouter = Router();
taxPricingRouter.use(authenticate, requireOrgScope);

const uuid = z.string().uuid();
const fail = (res: any, code: string, status = 400) => res.status(status).json({ error: { code } });
const org = (req: any) => req.auth!.organisationId as string | null;
const roundCurrency = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const tenantRequired = (req: any, res: any) => {
  if (!org(req)) {
    fail(res, 'ORGANISATION_REQUIRED', 409);
    return false;
  }
  return true;
};
const componentSchema = z.object({
  componentCode: z.enum(['CGST', 'SGST', 'IGST', 'STATE_EXCISE', 'AED', 'ACD', 'STATE_VAT', 'CESS', 'OTHER']),
  calculationBasis: z.enum([
    'PERCENT_EXCLUSIVE',
    'PERCENT_INCLUSIVE',
    'PER_LITRE_PURE_ALCOHOL',
    'PER_BULK_LITRE',
    'FIXED_PER_UNIT',
    'PRICE_SLAB'
  ]),
  rate: z.number().finite().min(0),
  slabMin: z.number().finite().nonnegative().optional(),
  slabMax: z.number().finite().positive().optional(),
  sourceReference: z.string().trim().min(8).max(500),
  sourceUri: z.string().url()
}).refine(value => value.slabMax == null || value.slabMin == null || value.slabMax > value.slabMin);

const recordPackAudit = async (
  executor: { query: (sql: string, values?: unknown[]) => Promise<any> },
  rulePackId: string,
  actorUserId: string,
  action: string,
  reason: string,
  metadata: Record<string, unknown> = {}
) => executor.query(
  `INSERT INTO tax_rule_pack_audit(rule_pack_id,actor_user_id,action,reason,metadata)
   VALUES($1,$2,$3,$4,$5::jsonb)`,
  [rulePackId, actorUserId, action, reason, JSON.stringify(metadata)]
);

taxPricingRouter.get('/tax/rule-packs', requirePermission('tax:read'), async (_req, res) => {
  const result = await pool.query(`SELECT p.*,COUNT(c.id)::int AS component_count
    FROM tax_rule_packs p LEFT JOIN tax_rule_components c ON c.rule_pack_id=p.id
    GROUP BY p.id ORDER BY p.jurisdiction_code,p.version_no DESC`);
  res.json({ data: result.rows });
});

taxPricingRouter.post('/tax/rule-packs', requirePermission('tax:manage-rules'), async (req: any, res) => {
  if (!req.auth!.isPlatformAdmin) return fail(res, 'PLATFORM_ADMIN_REQUIRED', 403);
  const parsed = z.object({
    jurisdictionCode: z.string().length(2).regex(/^[A-Z]{2}$/),
    packCode: z.string().trim().min(4).max(80).regex(/^[A-Z0-9-]+$/),
    versionNo: z.number().int().positive(),
    title: z.string().trim().min(5).max(200),
    effectiveFrom: z.string().date(),
    effectiveUntil: z.string().date().optional(),
    sourceRegister: z.array(z.object({
      reference: z.string().trim().min(8).max(500),
      uri: z.string().url()
    })).min(1)
  }).refine(value => !value.effectiveUntil || value.effectiveUntil >= value.effectiveFrom)
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const data = parsed.data;
    const created = await client.query(`INSERT INTO tax_rule_packs
        (jurisdiction_code,pack_code,version_no,title,effective_from,effective_until,source_register,created_by)
      VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8) RETURNING *`,
    [data.jurisdictionCode, data.packCode, data.versionNo, data.title, data.effectiveFrom,
      data.effectiveUntil ?? null, JSON.stringify(data.sourceRegister), req.auth!.userId]);
    await recordPackAudit(client, created.rows[0].id, req.auth!.userId, 'CREATED',
      'Created draft tax rule pack', { sourceCount: data.sourceRegister.length });
    await client.query('COMMIT');
    return res.status(201).json({ data: created.rows[0] });
  } catch (error: any) {
    await client.query('ROLLBACK');
    if (error?.code === '23505') return fail(res, 'TAX_PACK_VERSION_EXISTS', 409);
    throw error;
  } finally {
    client.release();
  }
});

taxPricingRouter.get('/tax/rule-packs/:packId/components', requirePermission('tax:read'), async (req, res) => {
  if (!uuid.safeParse(req.params.packId).success) return fail(res, 'INVALID_PACK_ID');
  const result = await pool.query(
    'SELECT * FROM tax_rule_components WHERE rule_pack_id=$1 ORDER BY component_code,calculation_basis,slab_min,slab_max',
    [req.params.packId]
  );
  res.json({ data: result.rows });
});

taxPricingRouter.post('/tax/rule-packs/:packId/components', requirePermission('tax:manage-rules'), async (req: any, res) => {
  if (!req.auth!.isPlatformAdmin) return fail(res, 'PLATFORM_ADMIN_REQUIRED', 403);
  if (!uuid.safeParse(req.params.packId).success) return fail(res, 'INVALID_PACK_ID');
  const parsed = componentSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const pack = await client.query(
      "SELECT id,status FROM tax_rule_packs WHERE id=$1 FOR UPDATE",
      [req.params.packId]
    );
    if (!pack.rowCount || !['DRAFT', 'REJECTED'].includes(pack.rows[0].status)) {
      await client.query('ROLLBACK');
      return fail(res, 'PACK_NOT_EDITABLE', 409);
    }

    const component = parsed.data;
    const existing = await client.query(`SELECT id FROM tax_rule_components
      WHERE rule_pack_id=$1 AND component_code=$2 AND calculation_basis=$3
        AND slab_min IS NOT DISTINCT FROM $4::numeric
        AND slab_max IS NOT DISTINCT FROM $5::numeric
      FOR UPDATE`,
    [req.params.packId, component.componentCode, component.calculationBasis,
      component.slabMin ?? null, component.slabMax ?? null]);

    const saved = existing.rowCount
      ? await client.query(`UPDATE tax_rule_components SET rate=$2,source_reference=$3,source_uri=$4
          WHERE id=$1 RETURNING *`,
        [existing.rows[0].id, component.rate, component.sourceReference, component.sourceUri])
      : await client.query(`INSERT INTO tax_rule_components
          (rule_pack_id,component_code,calculation_basis,rate,slab_min,slab_max,source_reference,source_uri,created_by)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [req.params.packId, component.componentCode, component.calculationBasis, component.rate,
          component.slabMin ?? null, component.slabMax ?? null, component.sourceReference,
          component.sourceUri, req.auth!.userId]);
    await recordPackAudit(client, req.params.packId, req.auth!.userId,
      existing.rowCount ? 'COMPONENT_UPDATED' : 'COMPONENT_ADDED', component.sourceReference,
      { componentCode: component.componentCode, calculationBasis: component.calculationBasis });
    await client.query('COMMIT');
    return res.status(existing.rowCount ? 200 : 201).json({ data: saved.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
});

taxPricingRouter.post('/tax/rule-packs/:packId/submit', requirePermission('tax:manage-rules'), async (req: any, res) => {
  if (!req.auth!.isPlatformAdmin) return fail(res, 'PLATFORM_ADMIN_REQUIRED', 403);
  if (!uuid.safeParse(req.params.packId).success) return fail(res, 'INVALID_PACK_ID');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const pack = await client.query('SELECT * FROM tax_rule_packs WHERE id=$1 FOR UPDATE', [req.params.packId]);
    if (!pack.rowCount || !['DRAFT', 'REJECTED'].includes(pack.rows[0].status)) {
      await client.query('ROLLBACK');
      return fail(res, 'PACK_NOT_SUBMITTABLE', 409);
    }
    const componentCount = await client.query(
      'SELECT COUNT(*)::int AS total FROM tax_rule_components WHERE rule_pack_id=$1',
      [req.params.packId]
    );
    if (!componentCount.rows[0].total) {
      await client.query('ROLLBACK');
      return fail(res, 'TAX_COMPONENTS_REQUIRED', 409);
    }
    const updated = await client.query(`UPDATE tax_rule_packs
      SET status='PENDING_REVIEW',submitted_by=$2,submitted_at=NOW(),
          reviewed_by=NULL,reviewed_at=NULL,review_notes=NULL
      WHERE id=$1 RETURNING *`, [req.params.packId, req.auth!.userId]);
    await recordPackAudit(client, req.params.packId, req.auth!.userId, 'SUBMITTED',
      'Submitted tax rule pack for independent review');
    await client.query('COMMIT');
    return res.json({ data: updated.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
});

taxPricingRouter.post('/tax/rule-packs/:packId/review', requirePermission('tax:review-rules'), async (req: any, res) => {
  if (!req.auth!.isPlatformAdmin) return fail(res, 'PLATFORM_ADMIN_REQUIRED', 403);
  if (!uuid.safeParse(req.params.packId).success) return fail(res, 'INVALID_PACK_ID');
  const parsed = z.object({
    decision: z.enum(['APPROVE', 'REJECT']),
    notes: z.string().trim().min(8).max(2000)
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const selected = await client.query('SELECT * FROM tax_rule_packs WHERE id=$1 FOR UPDATE', [req.params.packId]);
    if (!selected.rowCount) {
      await client.query('ROLLBACK');
      return fail(res, 'TAX_PACK_NOT_FOUND', 404);
    }
    const pack = selected.rows[0];
    if (pack.status !== 'PENDING_REVIEW' || pack.submitted_by === req.auth!.userId) {
      await client.query('ROLLBACK');
      return fail(res, 'INDEPENDENT_REVIEW_REQUIRED', 409);
    }
    const status = parsed.data.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    const updated = await client.query(`UPDATE tax_rule_packs
      SET status=$1,reviewed_by=$2,reviewed_at=NOW(),review_notes=$3
      WHERE id=$4 RETURNING *`,
    [status, req.auth!.userId, parsed.data.notes, pack.id]);
    await recordPackAudit(client, pack.id, req.auth!.userId, 'REVIEWED', parsed.data.notes,
      { decision: parsed.data.decision, status });
    await client.query('COMMIT');
    return res.json({ data: updated.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
});

taxPricingRouter.post('/tax/rule-packs/:packId/activate', requirePermission('tax:activate-rules'), async (req: any, res) => {
  if (!req.auth!.isPlatformAdmin) return fail(res, 'PLATFORM_ADMIN_REQUIRED', 403);
  if (!uuid.safeParse(req.params.packId).success) return fail(res, 'INVALID_PACK_ID');
  const parsed = z.object({ confirmation: z.literal('ACTIVATE_APPROVED_TAX_PACK') }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const packResult = await client.query('SELECT * FROM tax_rule_packs WHERE id=$1 FOR UPDATE', [req.params.packId]);
    if (!packResult.rowCount) {
      await client.query('ROLLBACK');
      return fail(res, 'TAX_PACK_NOT_FOUND', 404);
    }
    const pack = packResult.rows[0];
    if (pack.status !== 'APPROVED' || pack.submitted_by === req.auth!.userId ||
        pack.reviewed_by === req.auth!.userId || pack.reviewed_by === pack.submitted_by) {
      await client.query('ROLLBACK');
      return fail(res, 'THIRD_PARTY_ACTIVATION_REQUIRED', 409);
    }
    const components = await client.query(`SELECT COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE component_code='CGST')::int AS cgst,
        COUNT(*) FILTER (WHERE component_code='SGST')::int AS sgst,
        COUNT(*) FILTER (WHERE component_code='IGST')::int AS igst
      FROM tax_rule_components
      WHERE rule_pack_id=$1 AND source_uri IS NOT NULL AND source_reference IS NOT NULL`,
    [req.params.packId]);
    const counts = components.rows[0];
    if (!counts.total) {
      await client.query('ROLLBACK');
      return fail(res, 'SOURCED_COMPONENTS_REQUIRED', 409);
    }
    if ((counts.cgst > 0) !== (counts.sgst > 0) ||
        (counts.igst > 0 && (counts.cgst > 0 || counts.sgst > 0))) {
      await client.query('ROLLBACK');
      return fail(res, 'GST_COMPONENT_SET_INVALID', 409);
    }
    const updated = await client.query(`UPDATE tax_rule_packs
      SET status='ACTIVE',activated_by=$2,activated_at=NOW()
      WHERE id=$1 RETURNING *`, [pack.id, req.auth!.userId]);
    await recordPackAudit(client, pack.id, req.auth!.userId, 'ACTIVATED',
      'Independently activated approved tax rule pack',
      { jurisdictionCode: pack.jurisdiction_code, versionNo: pack.version_no });
    await client.query('COMMIT');
    return res.json({ data: updated.rows[0], enforcement: 'ACTIVE_FAIL_CLOSED' });
  } catch (error: any) {
    await client.query('ROLLBACK');
    if (error?.code === '23P01') return fail(res, 'TAX_PACK_EFFECTIVE_PERIOD_OVERLAP', 409);
    throw error;
  } finally {
    client.release();
  }
});

taxPricingRouter.post('/tax/products/:productId/profiles', requirePermission('tax:manage-products'), async (req: any, res) => {
  if (!tenantRequired(req, res)) return;
  if (!uuid.safeParse(req.params.productId).success) return fail(res, 'INVALID_PRODUCT_ID');
  const parsed = z.object({
    jurisdictionCode: z.string().length(2).regex(/^[A-Z]{2}$/),
    productClass: z.enum(['SPIRIT', 'WINE', 'BEER', 'NON_ALCOHOLIC', 'FOOD', 'OTHER']),
    abv: z.number().min(0).max(100),
    hsnCode: z.string().trim().max(32).optional(),
    exciseClassification: z.string().trim().max(120).optional(),
    gstExemptForAlcohol: z.boolean()
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const product = await pool.query(
    'SELECT id,product_type,abv FROM products WHERE id=$1 AND organisation_id=$2',
    [req.params.productId, org(req)]
  );
  if (!product.rowCount) return fail(res, 'PRODUCT_NOT_FOUND', 404);
  const data = parsed.data;
  if (['SPIRIT', 'WINE', 'BEER'].includes(data.productClass) && data.abv <= 0) {
    return fail(res, 'ALCOHOL_ABV_REQUIRED');
  }
  if (['SPIRIT', 'WINE', 'BEER'].includes(data.productClass) && !data.gstExemptForAlcohol) {
    return fail(res, 'ALCOHOL_GST_EXEMPTION_REQUIRED');
  }
  const result = await pool.query(`INSERT INTO tax_product_profiles
      (organisation_id,product_id,jurisdiction_code,product_class,abv,hsn_code,excise_classification,gst_exempt_for_alcohol,created_by)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
  [org(req), req.params.productId, data.jurisdictionCode, data.productClass, data.abv,
    data.hsnCode ?? null, data.exciseClassification ?? null, data.gstExemptForAlcohol, req.auth!.userId]);
  return res.status(201).json({ data: result.rows[0], status: 'PENDING_REVIEW' });
});

taxPricingRouter.get('/tax/products/:productId/profiles', requirePermission('tax:read'), async (req: any, res) => {
  if (!tenantRequired(req, res)) return;
  if (!uuid.safeParse(req.params.productId).success) return fail(res, 'INVALID_PRODUCT_ID');
  const result = await pool.query(`SELECT * FROM tax_product_profiles
    WHERE organisation_id=$1 AND product_id=$2 ORDER BY created_at DESC`,
  [org(req), req.params.productId]);
  res.json({ data: result.rows });
});

taxPricingRouter.post('/tax/product-profiles/:profileId/review', requirePermission('tax:manage-products'), async (req: any, res) => {
  if (!tenantRequired(req, res)) return;
  if (!uuid.safeParse(req.params.profileId).success) return fail(res, 'INVALID_PROFILE_ID');
  const parsed = z.object({
    decision: z.enum(['VERIFY', 'REJECT']),
    notes: z.string().trim().min(8).max(2000)
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(`UPDATE tax_product_profiles
      SET status=$1,reviewed_by=$2,reviewed_at=NOW(),review_notes=$3
      WHERE id=$4 AND organisation_id=$5 AND created_by<>$2 AND status='PENDING_REVIEW'
      RETURNING *`,
    [parsed.data.decision === 'VERIFY' ? 'VERIFIED' : 'REJECTED',
      req.auth!.userId, parsed.data.notes, req.params.profileId, org(req)]);
    if (!result.rowCount) {
      await client.query('ROLLBACK');
      return fail(res, 'INDEPENDENT_REVIEW_REQUIRED', 409);
    }
    await client.query(`INSERT INTO audit_events
        (organisation_id,actor_user_id,event_type,entity_type,entity_id,reason,metadata)
      VALUES($1,$2,'TAX_PRODUCT_PROFILE_REVIEWED','TAX_PRODUCT_PROFILE',$3,$4,$5::jsonb)`,
    [org(req), req.auth!.userId, result.rows[0].id, parsed.data.notes,
      JSON.stringify({ decision: parsed.data.decision, status: result.rows[0].status })]);
    await client.query('COMMIT');
    return res.json({ data: result.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
});

taxPricingRouter.post('/outlets/:outletId/prices', requirePermission('tax:manage-prices'), async (req: any, res) => {
  if (!tenantRequired(req, res)) return;
  if (!uuid.safeParse(req.params.outletId).success) return fail(res, 'INVALID_OUTLET_ID');
  const parsed = z.object({
    productId: uuid,
    profileId: uuid,
    channel: z.enum(['RETAIL', 'BAR']),
    measureType: z.enum(['UNIT', 'PEG', 'BOTTLE', 'PACKAGED']).optional(),
    unitPrice: z.number().positive(),
    mrp: z.number().positive().optional(),
    menuCeiling: z.number().positive().optional(),
    effectiveFrom: z.string().datetime(),
    effectiveUntil: z.string().datetime().optional()
  }).refine(value => !value.effectiveUntil || value.effectiveUntil > value.effectiveFrom)
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const data = parsed.data;
  const measureType = data.measureType ?? (data.channel === 'RETAIL' ? 'UNIT' : 'BOTTLE');
  try {
    validateTaxChannelMeasure({ channel: data.channel, measureType });
  } catch {
    return fail(res, 'INVALID_PRICE_MEASURE');
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const outlet = await client.query('SELECT id,state_code FROM outlets WHERE id=$1 AND organisation_id=$2',
      [req.params.outletId, org(req)]);
    const product = await client.query('SELECT id FROM products WHERE id=$1 AND organisation_id=$2',
      [data.productId, org(req)]);
    const profile = await client.query(`SELECT id,product_class,jurisdiction_code
      FROM tax_product_profiles
      WHERE id=$1 AND organisation_id=$2 AND product_id=$3 AND status='VERIFIED'`,
    [data.profileId, org(req), data.productId]);
    if (!outlet.rowCount || !product.rowCount || !profile.rowCount) {
      await client.query('ROLLBACK');
      return fail(res, 'OUTLET_PRODUCT_OR_VERIFIED_PROFILE_REQUIRED', 409);
    }
    if (outlet.rows[0].state_code !== profile.rows[0].jurisdiction_code) {
      await client.query('ROLLBACK');
      return fail(res, 'TAX_JURISDICTION_MISMATCH', 409);
    }
    if (data.channel === 'RETAIL' &&
        ['SPIRIT', 'WINE', 'BEER'].includes(profile.rows[0].product_class) &&
        data.mrp == null) {
      await client.query('ROLLBACK');
      return fail(res, 'ALCOHOL_MRP_REQUIRED', 400);
    }
    if (data.channel === 'RETAIL' && data.mrp != null && data.unitPrice > data.mrp) {
      await client.query('ROLLBACK');
      return fail(res, 'MRP_EXCEEDED', 400);
    }
    if (data.channel === 'BAR' && data.menuCeiling == null) {
      await client.query('ROLLBACK');
      return fail(res, 'BAR_MENU_CEILING_REQUIRED', 400);
    }
    const created = await client.query(`INSERT INTO outlet_tax_prices
        (organisation_id,outlet_id,product_id,profile_id,channel,measure_type,unit_price,mrp,menu_ceiling,effective_from,effective_until,created_by)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
    [org(req), req.params.outletId, data.productId, data.profileId, data.channel, measureType,
      data.unitPrice, data.mrp ?? null, data.menuCeiling ?? null, data.effectiveFrom,
      data.effectiveUntil ?? null, req.auth!.userId]);
    await client.query(`INSERT INTO audit_events
        (organisation_id,outlet_id,actor_user_id,event_type,entity_type,entity_id,metadata)
      VALUES($1,$2,$3,'TAX_OUTLET_PRICE_SUBMITTED','OUTLET_TAX_PRICE',$4,$5::jsonb)`,
    [org(req), req.params.outletId, req.auth!.userId, created.rows[0].id,
      JSON.stringify({ channel: data.channel, measureType, unitPrice: data.unitPrice })]);
    await client.query('COMMIT');
    return res.status(201).json({ data: created.rows[0], status: 'PENDING_REVIEW' });
  } catch (error: any) {
    await client.query('ROLLBACK');
    if (error?.code === '23P01') return fail(res, 'PRICE_EFFECTIVE_PERIOD_OVERLAP', 409);
    throw error;
  } finally {
    client.release();
  }
});

taxPricingRouter.post('/outlets/:outletId/prices/:priceId/review', requirePermission('tax:manage-prices'), async (req: any, res) => {
  if (!tenantRequired(req, res)) return;
  if (!uuid.safeParse(req.params.outletId).success || !uuid.safeParse(req.params.priceId).success) {
    return fail(res, 'INVALID_PRICE_ID');
  }
  const parsed = z.object({
    decision: z.enum(['APPROVE', 'REJECT']),
    notes: z.string().trim().min(8).max(2000)
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(`UPDATE outlet_tax_prices
      SET status=$1,reviewed_by=$2,reviewed_at=NOW(),review_notes=$3
      WHERE id=$4 AND outlet_id=$5 AND organisation_id=$6
        AND created_by<>$2 AND status='PENDING_REVIEW'
      RETURNING *`,
    [parsed.data.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED',
      req.auth!.userId, parsed.data.notes, req.params.priceId, req.params.outletId, org(req)]);
    if (!result.rowCount) {
      await client.query('ROLLBACK');
      return fail(res, 'INDEPENDENT_REVIEW_REQUIRED', 409);
    }
    await client.query(`INSERT INTO audit_events
        (organisation_id,outlet_id,actor_user_id,event_type,entity_type,entity_id,reason,metadata)
      VALUES($1,$2,$3,'TAX_OUTLET_PRICE_REVIEWED','OUTLET_TAX_PRICE',$4,$5,$6::jsonb)`,
    [org(req), req.params.outletId, req.auth!.userId, result.rows[0].id, parsed.data.notes,
      JSON.stringify({ decision: parsed.data.decision, status: result.rows[0].status })]);
    await client.query('COMMIT');
    return res.json({ data: result.rows[0] });
  } catch (error: any) {
    await client.query('ROLLBACK');
    if (error?.code === '23P01') return fail(res, 'PRICE_EFFECTIVE_PERIOD_OVERLAP', 409);
    throw error;
  } finally {
    client.release();
  }
});

taxPricingRouter.get('/tax/outlets/:outletId/prices', requirePermission('tax:read'), async (req: any, res) => {
  if (!tenantRequired(req, res)) return;
  if (!uuid.safeParse(req.params.outletId).success) return fail(res, 'INVALID_OUTLET_ID');
  const result = await pool.query(`SELECT p.*,pr.product_class,pr.abv,pr.jurisdiction_code
    FROM outlet_tax_prices p JOIN tax_product_profiles pr ON pr.id=p.profile_id
    WHERE p.organisation_id=$1 AND p.outlet_id=$2
    ORDER BY p.created_at DESC LIMIT 500`, [org(req), req.params.outletId]);
  res.json({ data: result.rows });
});

taxPricingRouter.post('/tax/quote', requirePermission('tax:read'), async (req: any, res) => {
  if (!tenantRequired(req, res)) return;
  const parsed = z.object({
    outletId: uuid,
    productId: uuid,
    channel: z.enum(['RETAIL', 'BAR']),
    measureType: z.enum(['UNIT', 'PEG', 'BOTTLE', 'PACKAGED']).optional(),
    volumeMl: z.number().int().positive().optional(),
    quantity: z.number().positive().max(10000)
  }).superRefine((value, context) => {
    if (value.channel === 'BAR' && value.measureType === 'PEG' && !value.volumeMl) {
      context.addIssue({ code: 'custom', message: 'PEG volume is required', path: ['volumeMl'] });
    }
    if (value.volumeMl != null && (value.channel !== 'BAR' || value.measureType !== 'PEG')) {
      context.addIssue({ code: 'custom', message: 'Volume override is only valid for a bar PEG', path: ['volumeMl'] });
    }
    if (value.channel === 'RETAIL' && value.measureType && value.measureType !== 'UNIT') {
      context.addIssue({ code: 'custom', message: 'Retail pricing uses UNIT measure', path: ['measureType'] });
    }
    if (value.channel === 'BAR' && value.measureType === 'UNIT') {
      context.addIssue({ code: 'custom', message: 'Bar pricing uses PEG, BOTTLE or PACKAGED', path: ['measureType'] });
    }
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const data = parsed.data;
  const measureType = data.measureType ?? (data.channel === 'RETAIL' ? 'UNIT' : 'BOTTLE');
  const requestHash = sha256(data);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const price = await client.query(`SELECT p.*,prod.pack_size_ml,pr.product_class,pr.abv,
        pr.gst_exempt_for_alcohol,pr.jurisdiction_code
      FROM outlet_tax_prices p
      JOIN tax_product_profiles pr ON pr.id=p.profile_id
      JOIN products prod ON prod.id=p.product_id
      JOIN outlets o ON o.id=p.outlet_id AND o.organisation_id=p.organisation_id
        AND o.state_code=pr.jurisdiction_code
      JOIN tax_rule_packs rp ON rp.jurisdiction_code=pr.jurisdiction_code AND rp.status='ACTIVE'
        AND CURRENT_DATE BETWEEN rp.effective_from AND COALESCE(rp.effective_until,'9999-12-31')
      WHERE p.organisation_id=$1 AND p.outlet_id=$2 AND p.product_id=$3
        AND p.channel=$4 AND p.measure_type=$5 AND p.status='APPROVED'
        AND pr.status='VERIFIED' AND p.effective_from<=NOW()
        AND (p.effective_until IS NULL OR p.effective_until>NOW())
      ORDER BY p.effective_from DESC,p.created_at DESC LIMIT 1`,
    [org(req), data.outletId, data.productId, data.channel, measureType]);
    if (!price.rowCount) {
      await client.query(`INSERT INTO tax_calculation_attempts
          (organisation_id,outlet_id,actor_user_id,outcome,reason_code,request_hash)
        VALUES($1,$2,$3,'DENY','ACTIVE_PACK_PROFILE_OR_PRICE_MISSING',$4)`,
      [org(req), data.outletId, req.auth!.userId, requestHash]);
      await client.query('COMMIT');
      return res.status(409).json({ error: { code: 'TAX_CONFIGURATION_INCOMPLETE' } });
    }

    const selectedPrice = price.rows[0];
    if (data.channel === 'BAR' && data.measureType === 'PEG' &&
        Number(data.volumeMl) > Number(selectedPrice.pack_size_ml)) {
      await client.query('ROLLBACK');
      return res.status(422).json({ error: { code: 'INVALID_PEG_VOLUME' } });
    }
    const rulePack = await client.query(`SELECT id FROM tax_rule_packs
      WHERE jurisdiction_code=$1 AND status='ACTIVE'
        AND CURRENT_DATE BETWEEN effective_from AND COALESCE(effective_until,'9999-12-31')
      ORDER BY version_no DESC LIMIT 1`,
    [selectedPrice.jurisdiction_code]);
    if (!rulePack.rowCount) {
      await client.query(`INSERT INTO tax_calculation_attempts
          (organisation_id,outlet_id,actor_user_id,outcome,reason_code,request_hash)
        VALUES($1,$2,$3,'DENY','ACTIVE_RULE_PACK_MISSING',$4)`,
      [org(req), data.outletId, req.auth!.userId, requestHash]);
      await client.query('COMMIT');
      return res.status(409).json({ error: { code: 'TAX_CONFIGURATION_INCOMPLETE' } });
    }
    const components = await client.query(`SELECT component_code,calculation_basis,rate,slab_min,slab_max
      FROM tax_rule_components WHERE rule_pack_id=$1 ORDER BY component_code,calculation_basis`,
    [rulePack.rows[0].id]);
    const result = calculateTax({
      unitPrice: Number(selectedPrice.unit_price),
      quantity: data.quantity,
      mrp: selectedPrice.mrp == null ? null : Number(selectedPrice.mrp),
      menuCeiling: selectedPrice.menu_ceiling == null ? null : Number(selectedPrice.menu_ceiling),
      abv: Number(selectedPrice.abv),
      packSizeMl: Number(data.volumeMl ?? selectedPrice.pack_size_ml),
      productClass: selectedPrice.product_class,
      gstExemptForAlcohol: Boolean(selectedPrice.gst_exempt_for_alcohol),
      channel: data.channel,
      components: components.rows
    });
    const snapshot = {
      request: { ...data, measureType },
      priceId: selectedPrice.id,
      profileId: selectedPrice.profile_id,
      rulePackId: rulePack.rows[0].id,
      result
    };
    const snapshotHash = sha256(snapshot);
    const saved = await client.query(`INSERT INTO tax_calculation_snapshots
        (organisation_id,outlet_id,product_id,profile_id,rule_pack_id,price_id,request_hash,snapshot,snapshot_hash)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9)
      RETURNING id,calculated_at,snapshot_hash`,
    [org(req), data.outletId, data.productId, selectedPrice.profile_id,
      rulePack.rows[0].id, selectedPrice.id, requestHash, JSON.stringify(snapshot), snapshotHash]);
    await client.query(`INSERT INTO tax_calculation_attempts
        (organisation_id,outlet_id,actor_user_id,outcome,reason_code,request_hash)
      VALUES($1,$2,$3,'ALLOW','CALCULATED',$4)`,
    [org(req), data.outletId, req.auth!.userId, requestHash]);
    await client.query('COMMIT');
    return res.json({ data: {
      currency: result.currency,
      unitPrice: Number(selectedPrice.unit_price),
      baseAmount: roundCurrency(result.baseAmount - result.inclusiveTax),
      taxAmount: result.taxTotal,
      lineTotal: result.grandTotal,
      breakdown: result.breakdown,
      snapshotId: saved.rows[0].id,
      snapshotHash,
      calculatedAt: saved.rows[0].calculated_at
    } });
  } catch (error: any) {
    await client.query('ROLLBACK');
    if (error instanceof Error && [
      'INVALID_TAX_INPUT', 'INVALID_PEG_VOLUME', 'MRP_EXCEEDED', 'BAR_MENU_CEILING_REQUIRED',
      'MENU_CEILING_EXCEEDED', 'ALCOHOL_GST_DOUBLE_CHARGE', 'GST_COMPONENT_CONFLICT',
      'GST_PAIR_INCOMPLETE'
    ].includes(error.message)) {
      return res.status(422).json({ error: { code: error.message } });
    }
    throw error;
  } finally {
    client.release();
  }
});

taxPricingRouter.get('/tax/attempts', requirePermission('tax:read'), async (req: any, res) => {
  if (!tenantRequired(req, res)) return;
  const result = await pool.query(`SELECT * FROM tax_calculation_attempts
    WHERE organisation_id=$1 ORDER BY created_at DESC LIMIT 250`, [org(req)]);
  res.json({ data: result.rows });
});

taxPricingRouter.get('/tax/platform/attempts', requirePermission('tax:read'), async (req: any, res) => {
  if (!req.auth!.isPlatformAdmin) return fail(res, 'PLATFORM_ADMIN_REQUIRED', 403);
  const result = await pool.query(`SELECT a.*,o.display_name AS organisation_name
    FROM tax_calculation_attempts a
    JOIN organisations o ON o.id=a.organisation_id
    WHERE o.organisation_type<>'PLATFORM'
    ORDER BY a.created_at DESC LIMIT 250`);
  res.json({ data: result.rows });
});

taxPricingRouter.get('/tax/snapshots', requirePermission('tax:read'), async (req: any, res) => {
  if (!tenantRequired(req, res)) return;
  const result = await pool.query(`SELECT id,outlet_id,product_id,request_hash,snapshot_hash,calculated_at
    FROM tax_calculation_snapshots WHERE organisation_id=$1
    ORDER BY calculated_at DESC LIMIT 250`, [org(req)]);
  res.json({ data: result.rows });
});
