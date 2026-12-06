import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { authenticate } from '../middleware/authenticate.js';
import { requireOrgScope } from '../middleware/requireOrgScope.js';
import { requirePermission } from '../middleware/requirePermission.js';
import { calculatePromotion } from '../services/promotionEngine.js';

export const promotionsRouter = Router();
promotionsRouter.use(authenticate, requireOrgScope);
const uuid = z.string().uuid();
const org = (req: any) => req.auth.organisationId;
const fail = (res: any, code: string, message: string, status = 400) => res.status(status).json({ error: { code, message } });
const promotionInput = z.object({
  code: z.string().trim().min(2).max(40).regex(/^[A-Za-z0-9_-]+$/),
  name: z.string().trim().min(2).max(120), description: z.string().max(1000).optional(),
  outletId: uuid.nullable().optional(), status: z.literal('DRAFT').default('DRAFT'),
  discountType: z.enum(['PERCENT','FIXED']), discountValue: z.number().positive(), maxDiscountMinor: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable().optional(),
  minSubtotalMinor: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).default(0), channel: z.enum(['ALL','RETAIL','BAR_BOTTLE','BAR_PACKAGED','BAR_PEG']).default('ALL'),
  eligibleProductIds: z.array(uuid).max(200).default([]), eligibleCategoryIds: z.array(uuid).max(100).default([]), daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).default([]), timezone: z.string().trim().min(1).max(64).default('Asia/Kolkata'),
  startsAt: z.string().datetime({offset:true}), endsAt: z.string().datetime({offset:true}), maxRedemptions: z.number().int().min(1).max(2147483647).nullable().optional()
}).superRefine((v,ctx)=>{if(Date.parse(v.endsAt)<=Date.parse(v.startsAt))ctx.addIssue({code:'custom',message:'endsAt must be after startsAt',path:['endsAt']});if(v.discountType==='PERCENT'&&(!Number.isInteger(v.discountValue)||v.discountValue>10000))ctx.addIssue({code:'custom',message:'Percentage discountValue is basis points from 1 to 10000',path:['discountValue']});if(v.discountType==='FIXED'&&!Number.isSafeInteger(v.discountValue))ctx.addIssue({code:'custom',message:'Fixed discountValue must be an integer in minor units',path:['discountValue']});if(new Set(v.daysOfWeek).size!==v.daysOfWeek.length)ctx.addIssue({code:'custom',message:'daysOfWeek cannot contain duplicates',path:['daysOfWeek']});try{new Intl.DateTimeFormat('en-US',{timeZone:v.timezone}).format(new Date());}catch{ctx.addIssue({code:'custom',message:'timezone must be a valid IANA timezone',path:['timezone']});}});

promotionsRouter.get('/catalogue/promotions', requirePermission('catalogue:read'), async (req,res)=>{
 const outletId=String(req.query.outletId??'');
 if(outletId&&!uuid.safeParse(outletId).success)return fail(res,'INVALID_OUTLET','outletId must be a UUID');
 const r=await pool.query(`SELECT * FROM catalogue_promotions WHERE organisation_id=$1 AND ($2='' OR outlet_id IS NULL OR outlet_id=$2) ORDER BY created_at DESC LIMIT 300`,[org(req),outletId]);
 res.json({data:r.rows});
});

promotionsRouter.post('/catalogue/promotions', requirePermission('catalogue:manage'), async (req,res)=>{
 const parsed=promotionInput.safeParse(req.body); if(!parsed.success)return res.status(400).json({error:{code:'VALIDATION_ERROR',details:parsed.error.flatten()}});
 const d=parsed.data, organisationId=org(req), client=await pool.connect();
 try{
  await client.query('BEGIN');
  if(d.outletId){const o=await client.query('SELECT id FROM outlets WHERE id=$1 AND organisation_id=$2 FOR SHARE',[d.outletId,organisationId]);if(!o.rowCount){await client.query('ROLLBACK');return fail(res,'OUTLET_NOT_FOUND','Outlet not found',404);}}
  if(d.eligibleProductIds.length){const p=await client.query(`SELECT COUNT(*)::int AS count FROM products WHERE organisation_id=$1 AND id=ANY($2::uuid[]) AND status='ACTIVE'`,[organisationId,d.eligibleProductIds]);if(p.rows[0].count!==d.eligibleProductIds.length){await client.query('ROLLBACK');return fail(res,'INVALID_PRODUCTS','One or more products are unavailable',404);}}
  if(d.eligibleCategoryIds.length){const c=await client.query(`SELECT COUNT(*)::int AS count FROM product_categories WHERE organisation_id=$1 AND id=ANY($2::uuid[]) AND status='ACTIVE'`,[organisationId,d.eligibleCategoryIds]);if(c.rows[0].count!==d.eligibleCategoryIds.length){await client.query('ROLLBACK');return fail(res,'INVALID_CATEGORIES','One or more categories are unavailable',404);}}
  const inserted=await client.query(`INSERT INTO catalogue_promotions(organisation_id,outlet_id,code,name,description,status,discount_type,discount_value,max_discount_minor,min_subtotal_minor,channel,eligible_product_ids,eligible_category_ids,days_of_week,timezone,starts_at,ends_at,max_redemptions,created_by,updated_by)
   VALUES($1,$2,UPPER($3),$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$19) RETURNING *`,[organisationId,d.outletId??null,d.code,d.name,d.description??null,d.status,d.discountType,d.discountValue,d.maxDiscountMinor??null,d.minSubtotalMinor,d.channel,d.eligibleProductIds,d.eligibleCategoryIds,d.daysOfWeek,d.timezone,d.startsAt,d.endsAt,d.maxRedemptions??null,req.auth!.userId]);
  await client.query(`INSERT INTO catalogue_promotion_events(organisation_id,promotion_id,event_type,actor_user_id,details) VALUES($1,$2,$3,$4,$5)`,[organisationId,inserted.rows[0].id,d.status==='ACTIVE'?'ACTIVATED':'CREATED',req.auth!.userId,JSON.stringify({code:d.code})]);
  await client.query('COMMIT');res.status(201).json({data:inserted.rows[0]});
 }catch(e:any){await client.query('ROLLBACK');if(e.code==='23505')return fail(res,'PROMOTION_CODE_EXISTS','Promotion code already exists',409);throw e;}finally{client.release();}
});

promotionsRouter.patch('/catalogue/promotions/:promotionId/status', requirePermission('catalogue:manage'), async(req,res)=>{
 const parsed=z.object({status:z.enum(['ACTIVE','PAUSED','ARCHIVED']),reason:z.string().trim().min(3).max(500)}).safeParse(req.body);if(!parsed.success)return res.status(400).json({error:{code:'VALIDATION_ERROR',details:parsed.error.flatten()}});
 const client=await pool.connect();try{await client.query('BEGIN');const r=await client.query(`UPDATE catalogue_promotions SET status=$1,updated_by=$2,updated_at=NOW() WHERE id=$3 AND organisation_id=$4 AND status<>'ARCHIVED' RETURNING *`,[parsed.data.status,req.auth!.userId,req.params.promotionId,org(req)]);if(!r.rowCount){await client.query('ROLLBACK');return fail(res,'PROMOTION_NOT_FOUND','Promotion not found or archived',404);}const event=parsed.data.status==='ACTIVE'?'ACTIVATED':parsed.data.status==='PAUSED'?'PAUSED':'ARCHIVED';await client.query(`INSERT INTO catalogue_promotion_events(organisation_id,promotion_id,event_type,actor_user_id,details) VALUES($1,$2,$3,$4,$5)`,[org(req),req.params.promotionId,event,req.auth!.userId,JSON.stringify({reason:parsed.data.reason})]);await client.query('COMMIT');res.json({data:r.rows[0]});}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
});

// Preview only: does not redeem, alter checkout totals, or post a financial/stock event.
promotionsRouter.post('/catalogue/promotions/:code/preview', requirePermission('catalogue:read'), async(req,res)=>{
 const parsed=z.object({outletId:uuid,channel:z.enum(['RETAIL','BAR_BOTTLE','BAR_PACKAGED','BAR_PEG']),lines:z.array(z.object({productId:uuid,quantity:z.number().int().positive().max(100000),unitPriceMinor:z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)})).min(1).max(100),at:z.string().datetime({offset:true}).optional()}).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:{code:'VALIDATION_ERROR',details:parsed.error.flatten()}});
 const d=parsed.data;const outlet=await pool.query('SELECT id FROM outlets WHERE id=$1 AND organisation_id=$2',[d.outletId,org(req)]);if(!outlet.rowCount)return fail(res,'OUTLET_NOT_FOUND','Outlet not found',404);
 const promotion=await pool.query(`SELECT * FROM catalogue_promotions WHERE organisation_id=$1 AND UPPER(code)=UPPER($2) AND (outlet_id IS NULL OR outlet_id=$3)`,[org(req),req.params.code,d.outletId]);if(!promotion.rowCount)return fail(res,'PROMOTION_NOT_FOUND','Promotion not found',404);
 const products=await pool.query(`SELECT id,category_id FROM products WHERE organisation_id=$1 AND status='ACTIVE' AND id=ANY($2::uuid[])`,[org(req),d.lines.map(x=>x.productId)]);if(products.rowCount!==new Set(d.lines.map(x=>x.productId)).size)return fail(res,'PRODUCT_NOT_FOUND','One or more products are unavailable',404);
 const categoryByProduct=new Map(products.rows.map((p:any)=>[p.id,p.category_id]));const p=promotion.rows[0];
 try{const result=calculatePromotion({code:p.code,discountType:p.discount_type,discountValue:Number(p.discount_value),maxDiscountMinor:p.max_discount_minor==null?null:Number(p.max_discount_minor),minSubtotalMinor:Number(p.min_subtotal_minor),eligibleProductIds:p.eligible_product_ids,eligibleCategoryIds:p.eligible_category_ids,channel:p.channel,startsAt:new Date(p.starts_at),endsAt:new Date(p.ends_at),daysOfWeek:p.days_of_week,timezone:p.timezone,maxRedemptions:p.max_redemptions,redemptionCount:p.redemption_count,status:p.status},d.lines.map(line=>({...line,categoryId:categoryByProduct.get(line.productId)??null})),d.at?new Date(d.at):new Date(),d.channel);await pool.query(`INSERT INTO catalogue_promotion_events(organisation_id,promotion_id,event_type,actor_user_id,details) VALUES($1,$2,'PREVIEWED',$3,$4)`,[org(req),p.id,req.auth!.userId,JSON.stringify({channel:d.channel,discountMinor:result.discountMinor})]);return res.json({data:{...result,previewOnly:true,redemptionRecorded:false}});}catch(e){return fail(res,'PROMOTION_NOT_APPLICABLE',e instanceof Error?e.message:'Promotion cannot be applied',422);}
});
