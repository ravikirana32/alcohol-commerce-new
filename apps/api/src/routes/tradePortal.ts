import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { authenticate } from '../middleware/authenticate.js';
import { requirePermission } from '../middleware/requirePermission.js';
import { requireOrgScope } from '../middleware/requireOrgScope.js';
import { requireEntitlement } from '../middleware/requireEntitlement.js';

export const tradePortalRouter = Router();
tradePortalRouter.use(authenticate, requireOrgScope, requireEntitlement('trade_portal'));
const uuid = z.string().uuid();
const org = (req: any) => req.auth.organisationId as string;
const fail = (res: any, code: string, message: string, status = 400) =>
  res.status(status).json({ error: { code, message } });

async function reviewPartnerProfile(req: any, res: any, legacyResponse = false) {
  if (!req.auth?.isPlatformAdmin) return fail(res, 'PLATFORM_ADMIN_REQUIRED', 'Platform administrator required', 403);
  if (!uuid.safeParse(req.params.organisationId).success) return fail(res, 'INVALID_ORGANISATION_ID', 'Invalid organisation id');
  const parsed = z.object({
    decision: z.enum(['APPROVED','REJECTED']),
    reviewReference: z.string().trim().min(4).max(120),
    reviewNote: z.string().trim().min(3).max(2000)
  }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const profile = await c.query(`SELECT p.id,p.status,p.partner_type,o.organisation_type
      FROM trade_partner_profiles p JOIN organisations o ON o.id=p.organisation_id
      WHERE p.organisation_id=$1 AND o.organisation_type IN ('BRAND','DISTRIBUTOR')
      FOR UPDATE OF p,o`, [req.params.organisationId]);
    if (!profile.rowCount) {
      await c.query('ROLLBACK');
      return fail(res, 'TRADE_PROFILE_NOT_FOUND', 'Brand or distributor profile not found', 404);
    }
    if (profile.rows[0].partner_type !== profile.rows[0].organisation_type) {
      await c.query('ROLLBACK');
      return fail(res, 'PROFILE_TYPE_MISMATCH', 'Partner profile type does not match the organisation type', 409);
    }
    if (profile.rows[0].status !== 'SUBMITTED') {
      await c.query('ROLLBACK');
      return fail(res, 'PROFILE_NOT_SUBMITTED', 'Only submitted trade partner profiles can be reviewed', 409);
    }
    const updated = await c.query(`UPDATE trade_partner_profiles SET status=$1,updated_at=NOW()
      WHERE organisation_id=$2 RETURNING *`, [parsed.data.decision, req.params.organisationId]);
    const review = await c.query(`INSERT INTO trade_partner_profile_reviews
      (organisation_id,decision,review_reference,review_note,reviewer_user_id)
      VALUES($1,$2,$3,$4,$5) RETURNING *`,
      [req.params.organisationId,parsed.data.decision,parsed.data.reviewReference,parsed.data.reviewNote,req.auth.userId]);
    await c.query('COMMIT');
    res.json({ data: legacyResponse ? updated.rows[0] : { profile: updated.rows[0], review: review.rows[0] } });
  } catch (error) {
    await c.query('ROLLBACK');
    throw error;
  } finally {
    c.release();
  }
}

tradePortalRouter.get('/platform/trade/overview', requirePermission('platform:manage'), async (req: any, res: any) => {
  if (!req.auth?.isPlatformAdmin) return fail(res, 'PLATFORM_ADMIN_REQUIRED', 'Platform administrator required', 403);
  const pagination = z.object({
    limit: z.coerce.number().int().min(1).max(100).default(25),
    offset: z.coerce.number().int().min(0).default(0),
    relationshipStatus: z.enum(['ALL','PENDING','ACTIVE','REJECTED','SUSPENDED']).default('ALL'),
    relationshipQuery: z.string().trim().max(120).default('')
  }).safeParse(req.query);
  if (!pagination.success) return res.status(400).json({ error: pagination.error.flatten() });
  const { limit, offset, relationshipStatus, relationshipQuery } = pagination.data;
  const query = relationshipQuery.toLowerCase();
  const [partners, relationships, relationshipCount] = await Promise.all([
    pool.query(`SELECT o.id organisation_id,o.display_name,o.legal_name,o.organisation_type,o.status organisation_status,
        p.partner_type,p.public_name,p.status profile_status,p.contact_email,p.contact_phone,p.gstin,p.updated_at,
        latest_review.decision latest_review_decision,latest_review.review_reference latest_review_reference,
        latest_review.review_note latest_review_note,latest_review.reviewed_at latest_reviewed_at
      FROM organisations o LEFT JOIN trade_partner_profiles p ON p.organisation_id=o.id
      LEFT JOIN LATERAL (
        SELECT r.decision,r.review_reference,r.review_note,r.reviewed_at,u.display_name reviewer_name
        FROM trade_partner_profile_reviews r LEFT JOIN users u ON u.id=r.reviewer_user_id
        WHERE r.organisation_id=o.id
        ORDER BY r.reviewed_at DESC,r.id DESC LIMIT 1
      ) latest_review ON TRUE
      WHERE o.organisation_type IN ('BRAND','DISTRIBUTOR') ORDER BY o.display_name`),
    pool.query(`SELECT r.id,r.status,r.requested_at,r.decided_at,
        requester.display_name requested_by_name,decider.display_name decided_by_name,
        s.display_name supplier_name,s.organisation_type supplier_type,
        b.display_name buyer_name,b.organisation_type buyer_type
      FROM trade_relationships r
      JOIN organisations s ON s.id=r.supplier_organisation_id
      JOIN organisations b ON b.id=r.buyer_organisation_id
      LEFT JOIN users requester ON requester.id=r.requested_by
      LEFT JOIN users decider ON decider.id=r.decided_by
      WHERE ($3='ALL' OR r.status=$3)
        AND ($4='' OR s.display_name ILIKE '%'||$4||'%' OR b.display_name ILIKE '%'||$4||'%')
      ORDER BY r.requested_at DESC,r.id DESC LIMIT $1 OFFSET $2`, [limit,offset,relationshipStatus,query]),
    pool.query(`SELECT COUNT(*)::int total FROM trade_relationships r
      JOIN organisations s ON s.id=r.supplier_organisation_id
      JOIN organisations b ON b.id=r.buyer_organisation_id
      WHERE ($1='ALL' OR r.status=$1)
        AND ($2='' OR s.display_name ILIKE '%'||$2||'%' OR b.display_name ILIKE '%'||$2||'%')`,
      [relationshipStatus,query])
  ]);
  res.json({ data: {
    partners: partners.rows,
    relationships: relationships.rows,
    relationshipPagination: {
      limit, offset, returned: relationships.rows.length, total: relationshipCount.rows[0].total,
      relationshipStatus, relationshipQuery
    }
  } });
});

// Partner organisation submits a brand/distributor profile. Platform review is separate.
tradePortalRouter.post('/trade/profile', requirePermission('trade:manage'), async (req: any, res: any) => {
  const parsed = z.object({
    partnerType: z.enum(['BRAND','DISTRIBUTOR']),
    publicName: z.string().trim().min(2).max(160),
    gstin: z.string().trim().max(15).optional(),
    contactEmail: z.string().email().optional(),
    contactPhone: z.string().trim().max(30).optional()
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const organisation = await pool.query('SELECT organisation_type FROM organisations WHERE id=$1', [org(req)]);
  if (!organisation.rowCount || !['BRAND','DISTRIBUTOR'].includes(organisation.rows[0].organisation_type))
    return fail(res,'PARTNER_ORGANISATION_REQUIRED','Only brand or distributor organisations can submit this profile',403);
  const d=parsed.data;
  if (d.partnerType !== organisation.rows[0].organisation_type)
    return fail(res,'PARTNER_TYPE_MISMATCH','Partner type must match the organisation type',400);
  const r=await pool.query(`INSERT INTO trade_partner_profiles
    (organisation_id,partner_type,public_name,gstin,contact_email,contact_phone,status)
    VALUES($1,$2,$3,$4,$5,$6,'SUBMITTED')
    ON CONFLICT(organisation_id) DO UPDATE SET partner_type=EXCLUDED.partner_type,
      public_name=EXCLUDED.public_name,gstin=EXCLUDED.gstin,contact_email=EXCLUDED.contact_email,
      contact_phone=EXCLUDED.contact_phone,status='SUBMITTED',updated_at=NOW() RETURNING *`,
    [org(req),d.partnerType,d.publicName,d.gstin??null,d.contactEmail??null,d.contactPhone??null]);
  res.status(201).json({data:r.rows[0]});
});

tradePortalRouter.get('/trade/profile', requirePermission('trade:read'), async (req: any, res: any) => {
  const organisation = await pool.query(`SELECT organisation_type FROM organisations
    WHERE id=$1 AND organisation_type IN ('BRAND','DISTRIBUTOR')`, [org(req)]);
  if (!organisation.rowCount) return fail(res,'PARTNER_ORGANISATION_REQUIRED','Only brand or distributor organisations have trade partner profiles',403);
  const profile = await pool.query('SELECT * FROM trade_partner_profiles WHERE organisation_id=$1', [org(req)]);
  res.json({ data: profile.rows[0] ?? null });
});

tradePortalRouter.get('/trade/partners', requirePermission('trade:read'), async (req: any, res: any) => {
  const buyer = await pool.query(`SELECT id FROM organisations
    WHERE id=$1 AND status='ACTIVE' AND organisation_type IN ('RETAILER','BAR_OPERATOR')`, [org(req)]);
  if (!buyer.rowCount) return fail(res,'BUYER_ORGANISATION_REQUIRED','Only active retailer or bar organisations can discover suppliers',403);
  const partners = await pool.query(`SELECT o.id organisation_id,o.display_name,o.organisation_type,
      p.public_name,p.contact_email,p.gstin
    FROM trade_partner_profiles p JOIN organisations o ON o.id=p.organisation_id
    WHERE p.status='APPROVED' AND p.partner_type=o.organisation_type AND o.status='ACTIVE'
      AND o.organisation_type IN ('BRAND','DISTRIBUTOR')
    ORDER BY COALESCE(p.public_name,o.display_name)`);
  res.json({ data: partners.rows });
});

// Keep the approval URL for existing clients, but require the same review evidence as the decision endpoint.
tradePortalRouter.post('/platform/trade/profiles/:organisationId/review', requirePermission('platform:manage'), async (req: any, res: any) => reviewPartnerProfile(req, res));
tradePortalRouter.post('/platform/trade/profiles/:organisationId/approve', requirePermission('platform:manage'), async (req: any, res: any) => {
  req.body = { ...(req.body ?? {}), decision: 'APPROVED' };
  return reviewPartnerProfile(req, res, true);
});

tradePortalRouter.post('/trade/relationships', requirePermission('trade:manage'), async(req: any,res: any)=>{
  const parsed=z.object({supplierOrganisationId:uuid}).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:parsed.error.flatten()});
  if(parsed.data.supplierOrganisationId===org(req))return fail(res,'INVALID_PARTNER','Cannot create a relationship with the same organisation');
  const supplier=await pool.query(`SELECT p.organisation_id FROM trade_partner_profiles p
    JOIN organisations o ON o.id=p.organisation_id
    WHERE p.organisation_id=$1 AND p.status='APPROVED' AND p.partner_type=o.organisation_type AND o.status='ACTIVE'
      AND o.organisation_type IN ('BRAND','DISTRIBUTOR')`,[parsed.data.supplierOrganisationId]);
  if(!supplier.rowCount)return fail(res,'SUPPLIER_NOT_APPROVED','Supplier organisation is not an approved active trade partner',404);
  const buyer=await pool.query(`SELECT id FROM organisations WHERE id=$1 AND status='ACTIVE' AND organisation_type IN ('RETAILER','BAR_OPERATOR')`,[org(req)]);
  if(!buyer.rowCount)return fail(res,'BUYER_ORGANISATION_REQUIRED','Only active retailer or bar organisations can request trade relationships',403);
  const r=await pool.query(`INSERT INTO trade_relationships(supplier_organisation_id,buyer_organisation_id,requested_by)
    VALUES($1,$2,$3) ON CONFLICT(supplier_organisation_id,buyer_organisation_id)
    DO UPDATE SET status=CASE WHEN trade_relationships.status IN ('REJECTED','SUSPENDED') THEN 'PENDING' ELSE trade_relationships.status END,
    requested_by=EXCLUDED.requested_by,requested_at=NOW() RETURNING *`,
    [parsed.data.supplierOrganisationId,org(req),req.auth!.userId]);
  res.status(201).json({data:r.rows[0]});
});

tradePortalRouter.post('/trade/relationships/:relationshipId/decision', requirePermission('trade:manage'), async(req: any,res: any)=>{
  const parsed=z.object({decision:z.enum(['ACTIVE','REJECTED'])}).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:parsed.error.flatten()});
  const r=await pool.query(`UPDATE trade_relationships SET status=$1,decided_by=$2,decided_at=NOW()
    WHERE id=$3 AND supplier_organisation_id=$4 AND status='PENDING' RETURNING *`,
    [parsed.data.decision,req.auth!.userId,req.params.relationshipId,org(req)]);
  if(!r.rowCount)return fail(res,'RELATIONSHIP_NOT_PENDING','Pending relationship not found for this supplier',404);
  res.json({data:r.rows[0]});
});

tradePortalRouter.get('/trade/relationships', requirePermission('trade:read'), async(req: any,res: any)=>{
  const r=await pool.query(`SELECT tr.*,s.display_name supplier_name,b.display_name buyer_name
    FROM trade_relationships tr JOIN organisations s ON s.id=tr.supplier_organisation_id
    JOIN organisations b ON b.id=tr.buyer_organisation_id
    WHERE tr.supplier_organisation_id=$1 OR tr.buyer_organisation_id=$1
    ORDER BY tr.requested_at DESC`,[org(req)]);
  res.json({data:r.rows});
});

tradePortalRouter.get('/trade/catalogue/own', requirePermission('trade:read'), async (req: any, res: any) => {
  const profile = await pool.query(`SELECT 1 FROM trade_partner_profiles p JOIN organisations o ON o.id=p.organisation_id
    WHERE p.organisation_id=$1 AND p.partner_type=o.organisation_type
      AND o.organisation_type IN ('BRAND','DISTRIBUTOR')`, [org(req)]);
  if (!profile.rowCount) return fail(res,'PARTNER_ORGANISATION_REQUIRED','Only brand or distributor organisations have a trade catalogue',403);
  const items = await pool.query(`SELECT i.id catalogue_item_id,i.product_id,i.trade_sku,i.trade_price,
      i.minimum_order_quantity,i.status,p.sku,p.name
    FROM trade_catalogue_items i JOIN products p ON p.id=i.product_id
    WHERE i.supplier_organisation_id=$1 ORDER BY p.name`, [org(req)]);
  res.json({ data: items.rows });
});

tradePortalRouter.get('/trade/products/own', requirePermission('trade:manage'), async (req: any, res: any) => {
  const organisation = await pool.query(`SELECT id FROM organisations
    WHERE id=$1 AND organisation_type IN ('BRAND','DISTRIBUTOR')`, [org(req)]);
  if (!organisation.rowCount) return fail(res,'PARTNER_ORGANISATION_REQUIRED','Only brand or distributor organisations can publish trade products',403);
  const products = await pool.query(`SELECT id product_id,sku,name,pack_size_ml,product_type
    FROM products WHERE organisation_id=$1 AND status='ACTIVE' ORDER BY name`, [org(req)]);
  res.json({ data: products.rows });
});

tradePortalRouter.post('/trade/catalogue', requirePermission('trade:manage'), async(req: any,res: any)=>{
  const parsed=z.object({productId:uuid,tradeSku:z.string().trim().max(80).optional(),
    tradePrice:z.number().nonnegative(),minimumOrderQuantity:z.number().positive().default(1)}).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:parsed.error.flatten()});
  const profile=await pool.query(`SELECT 1 FROM trade_partner_profiles p JOIN organisations o ON o.id=p.organisation_id
    WHERE p.organisation_id=$1 AND p.status='APPROVED' AND p.partner_type=o.organisation_type
      AND o.status='ACTIVE' AND o.organisation_type IN ('BRAND','DISTRIBUTOR')`,[org(req)]);
  if(!profile.rowCount)return fail(res,'PARTNER_PROFILE_NOT_APPROVED','Approved brand/distributor profile required',403);
  const product=await pool.query("SELECT id FROM products WHERE id=$1 AND organisation_id=$2 AND status='ACTIVE'",[parsed.data.productId,org(req)]);
  if(!product.rowCount)return fail(res,'PRODUCT_NOT_FOUND','Active product not found in this organisation',404);
  const d=parsed.data;
  const r=await pool.query(`INSERT INTO trade_catalogue_items(supplier_organisation_id,product_id,trade_sku,trade_price,minimum_order_quantity)
    VALUES($1,$2,$3,$4,$5) ON CONFLICT(supplier_organisation_id,product_id)
    DO UPDATE SET trade_sku=EXCLUDED.trade_sku,trade_price=EXCLUDED.trade_price,
      minimum_order_quantity=EXCLUDED.minimum_order_quantity,status='ACTIVE',updated_at=NOW() RETURNING *`,
    [org(req),d.productId,d.tradeSku??null,d.tradePrice,d.minimumOrderQuantity]);
  res.status(201).json({data:r.rows[0]});
});

tradePortalRouter.get('/trade/catalogue', requirePermission('trade:read'), async(req: any,res: any)=>{
  const supplierId=uuid.safeParse(req.query.supplierOrganisationId);
  if(!supplierId.success)return fail(res,'SUPPLIER_REQUIRED','supplierOrganisationId is required');
  const supplier=await pool.query(`SELECT 1 FROM trade_partner_profiles p JOIN organisations o ON o.id=p.organisation_id
    WHERE p.organisation_id=$1 AND p.status='APPROVED' AND p.partner_type=o.organisation_type
      AND o.status='ACTIVE' AND o.organisation_type IN ('BRAND','DISTRIBUTOR')`,[supplierId.data]);
  if(!supplier.rowCount)return fail(res,'SUPPLIER_NOT_APPROVED','Supplier profile is not approved and active',403);
  const rel=await pool.query("SELECT 1 FROM trade_relationships WHERE supplier_organisation_id=$1 AND buyer_organisation_id=$2 AND status='ACTIVE'",
    [supplierId.data,org(req)]);
  if(!rel.rowCount)return fail(res,'TRADE_RELATIONSHIP_REQUIRED','An active supplier relationship is required',403);
  const r=await pool.query(`SELECT i.id catalogue_item_id,i.trade_sku,i.trade_price,i.minimum_order_quantity,
    p.id product_id,p.sku,p.name,p.pack_size_ml,p.product_type
    FROM trade_catalogue_items i JOIN products p ON p.id=i.product_id
    WHERE i.supplier_organisation_id=$1 AND i.status='ACTIVE' AND p.status='ACTIVE'
    ORDER BY p.name`,[supplierId.data]);
  res.json({data:r.rows});
});

tradePortalRouter.post('/trade/orders', requirePermission('trade:manage'), async(req: any,res: any)=>{
  const parsed=z.object({supplierOrganisationId:uuid,orderNumber:z.string().trim().min(2).max(60),
    notes:z.string().max(1000).optional(),lines:z.array(z.object({catalogueItemId:uuid,quantity:z.number().positive()})).min(1).max(200)}).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:parsed.error.flatten()});
  const d=parsed.data,c=await pool.connect();
  try{
    await c.query('BEGIN');
    const supplier=await c.query(`SELECT 1 FROM trade_partner_profiles p JOIN organisations o ON o.id=p.organisation_id
      WHERE p.organisation_id=$1 AND p.status='APPROVED' AND p.partner_type=o.organisation_type
        AND o.status='ACTIVE' AND o.organisation_type IN ('BRAND','DISTRIBUTOR') FOR SHARE OF p,o`,
      [d.supplierOrganisationId]);
    if(!supplier.rowCount){await c.query('ROLLBACK');return fail(res,'SUPPLIER_NOT_APPROVED','Supplier profile is not approved and active',403);}
    const rel=await c.query("SELECT 1 FROM trade_relationships WHERE supplier_organisation_id=$1 AND buyer_organisation_id=$2 AND status='ACTIVE' FOR SHARE",
      [d.supplierOrganisationId,org(req)]);
    if(!rel.rowCount){await c.query('ROLLBACK');return fail(res,'TRADE_RELATIONSHIP_REQUIRED','Active supplier relationship required',403);}
    const ids=d.lines.map((x: any)=>x.catalogueItemId);
    const items=await c.query(`SELECT i.id,i.product_id,i.trade_price,i.minimum_order_quantity
      FROM trade_catalogue_items i JOIN products p ON p.id=i.product_id
      WHERE i.supplier_organisation_id=$1 AND i.id=ANY($2::uuid[]) AND i.status='ACTIVE' AND p.status='ACTIVE' FOR SHARE`,
      [d.supplierOrganisationId,ids]);
    if(items.rowCount!==ids.length){await c.query('ROLLBACK');return fail(res,'CATALOGUE_ITEM_INVALID','One or more catalogue items are unavailable',409);}
    const byId=new Map(items.rows.map((x: any)=>[x.id,x]));
    let subtotalCents=0;
    for(const line of d.lines){const item:any=byId.get(line.catalogueItemId);if(line.quantity<Number(item.minimum_order_quantity)){await c.query('ROLLBACK');return fail(res,'BELOW_MINIMUM_ORDER','Quantity is below supplier minimum order quantity');}subtotalCents+=Math.round(line.quantity*Number(item.trade_price)*100);}
    const order=await c.query(`INSERT INTO trade_orders(order_number,supplier_organisation_id,buyer_organisation_id,status,subtotal,notes,created_by)
      VALUES($1,$2,$3,'SUBMITTED',$4,$5,$6) RETURNING *`,
      [d.orderNumber,d.supplierOrganisationId,org(req),subtotalCents/100,d.notes??null,req.auth!.userId]);
    for(const line of d.lines){const item:any=byId.get(line.catalogueItemId);await c.query(`INSERT INTO trade_order_lines(trade_order_id,product_id,quantity,unit_price,line_total)
      VALUES($1,$2,$3,$4,$5)`,[order.rows[0].id,item.product_id,line.quantity,item.trade_price,Math.round(line.quantity*Number(item.trade_price)*100)/100]);}
    await c.query('COMMIT');res.status(201).json({data:order.rows[0]});
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
});

tradePortalRouter.post('/trade/orders/:orderId/status', requirePermission('trade:manage'), async(req: any,res: any)=>{
  const parsed=z.object({status:z.enum(['ACCEPTED','REJECTED','PROCESSING','DISPATCHED','DELIVERED','CANCELLED'])}).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:parsed.error.flatten()});
  const allowed:any={SUBMITTED:['ACCEPTED','REJECTED','CANCELLED'],ACCEPTED:['PROCESSING','CANCELLED'],PROCESSING:['DISPATCHED','CANCELLED'],DISPATCHED:['DELIVERED']};
  const c=await pool.connect();
  try{
    await c.query('BEGIN');
    const q=await c.query('SELECT * FROM trade_orders WHERE id=$1 AND (supplier_organisation_id=$2 OR buyer_organisation_id=$2) FOR UPDATE',[req.params.orderId,org(req)]);
    if(!q.rowCount){await c.query('ROLLBACK');return fail(res,'TRADE_ORDER_NOT_FOUND','Trade order not found',404);}
    const order=q.rows[0],next=parsed.data.status;
    if(!(allowed[order.status]||[]).includes(next)){await c.query('ROLLBACK');return fail(res,'INVALID_TRADE_ORDER_TRANSITION',`Cannot transition ${order.status} to ${next}`,409);}
    if(['ACCEPTED','REJECTED','PROCESSING','DISPATCHED','DELIVERED'].includes(next)&&order.supplier_organisation_id!==org(req)){await c.query('ROLLBACK');return fail(res,'SUPPLIER_ACTION_REQUIRED','Only supplier can perform this transition',403);}
    if(next==='CANCELLED'&&order.buyer_organisation_id!==org(req)){await c.query('ROLLBACK');return fail(res,'BUYER_ACTION_REQUIRED','Only buyer can cancel this order',403);}
    const updated=await c.query('UPDATE trade_orders SET status=$1,decided_by=$2,updated_at=NOW() WHERE id=$3 RETURNING *',[next,req.auth!.userId,order.id]);
    await c.query('COMMIT');res.json({data:updated.rows[0]});
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
});

tradePortalRouter.get('/trade/orders', requirePermission('trade:read'), async(req: any,res: any)=>{
  const r=await pool.query(`SELECT t.*,s.display_name supplier_name,b.display_name buyer_name
    FROM trade_orders t JOIN organisations s ON s.id=t.supplier_organisation_id
    JOIN organisations b ON b.id=t.buyer_organisation_id
    WHERE t.supplier_organisation_id=$1 OR t.buyer_organisation_id=$1
    ORDER BY t.created_at DESC LIMIT 200`,[org(req)]);
  res.json({data:r.rows});
});


// P537 append-only dispatch and receipt evidence. A buyer receipt is evidence only;
// inventory receipt/GRN and accounting posting remain separate controlled workflows.
tradePortalRouter.post('/trade/orders/:orderId/fulfilment-evidence', requirePermission('trade:manage'), async (req: any, res: any) => {
  const parsed = z.object({
    eventType: z.enum(['DISPATCH_NOTE','CARRIER_HANDOFF','DELIVERY_ATTEMPT','BUYER_RECEIPT','RECEIPT_EXCEPTION']),
    referenceNumber: z.string().trim().max(120).optional(),
    quantityReceived: z.number().nonnegative().optional(),
    notes: z.string().max(2000).optional(),
    evidenceUri: z.string().url().max(1000).optional()
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const order = await pool.query(`SELECT id,supplier_organisation_id,buyer_organisation_id,status
    FROM trade_orders WHERE id=$1 AND (supplier_organisation_id=$2 OR buyer_organisation_id=$2)`, [req.params.orderId, org(req)]);
  if (!order.rowCount) return fail(res, 'TRADE_ORDER_NOT_FOUND', 'Trade order not found', 404);
  const d = parsed.data, row = order.rows[0];
  const supplierEvents = ['DISPATCH_NOTE','CARRIER_HANDOFF','DELIVERY_ATTEMPT'];
  if (supplierEvents.includes(d.eventType) && row.supplier_organisation_id !== org(req))
    return fail(res, 'SUPPLIER_ACTION_REQUIRED', 'Only the supplier can submit dispatch evidence', 403);
  if (['BUYER_RECEIPT','RECEIPT_EXCEPTION'].includes(d.eventType) && row.buyer_organisation_id !== org(req))
    return fail(res, 'BUYER_ACTION_REQUIRED', 'Only the buyer can submit receipt evidence', 403);
  if (d.eventType === 'BUYER_RECEIPT' && row.status !== 'DISPATCHED')
    return fail(res, 'ORDER_NOT_DISPATCHED', 'Buyer receipt evidence requires a dispatched order', 409);
  const result = await pool.query(`INSERT INTO trade_order_fulfilment_events
    (trade_order_id,organisation_id,event_type,reference_number,quantity_received,notes,evidence_uri,created_by)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [row.id, org(req), d.eventType, d.referenceNumber ?? null, d.quantityReceived ?? null,
      d.notes ?? null, d.evidenceUri ?? null, req.auth!.userId]);
  res.status(201).json({ data: result.rows[0] });
});

tradePortalRouter.get('/trade/orders/:orderId/fulfilment-evidence', requirePermission('trade:read'), async (req: any, res: any) => {
  const access = await pool.query('SELECT 1 FROM trade_orders WHERE id=$1 AND (supplier_organisation_id=$2 OR buyer_organisation_id=$2)', [req.params.orderId, org(req)]);
  if (!access.rowCount) return fail(res, 'TRADE_ORDER_NOT_FOUND', 'Trade order not found', 404);
  const result = await pool.query(`SELECT id,event_type,reference_number,quantity_received,notes,evidence_uri,created_at
    FROM trade_order_fulfilment_events WHERE trade_order_id=$1 ORDER BY created_at,id`, [req.params.orderId]);
  res.json({ data: result.rows });
});
