import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { authenticate } from '../middleware/authenticate.js';
import { requirePermission } from '../middleware/requirePermission.js';
import { requireOrgScope } from '../middleware/requireOrgScope.js';
import { canRedeemPoints } from '../services/p639CustomerExperiencePolicy.js';

export const customerExperienceRouter = Router();
customerExperienceRouter.use(authenticate, requireOrgScope);
const uuid=z.string().uuid();
const org=(req:any)=>req.auth.organisationId as string;
const fail=(res:any,code:string,message:string,status=400)=>res.status(status).json({error:{code,message}});
const parse=(schema:z.ZodTypeAny,body:unknown)=>schema.safeParse(body);

customerExperienceRouter.post('/crm/customers',requirePermission('crm:manage'),async(req,res)=>{
 const s=parse(z.object({displayName:z.string().trim().max(120).optional(),phone:z.string().trim().max(20).optional(),email:z.string().email().optional()}),req.body);
 if(!s.success)return res.status(400).json({error:s.error.flatten()});
 if(!s.data.phone&&!s.data.email)return fail(res,'CUSTOMER_CONTACT_REQUIRED','Phone or email is required');
 const c=await pool.connect();try{await c.query('BEGIN');
 const before=s.data.phone?await c.query('SELECT id,display_name,phone_e164,email,status,preferences FROM customers WHERE organisation_id=$1 AND phone_e164=$2 FOR UPDATE',[org(req),s.data.phone]):{rowCount:0,rows:[]};
 const r=await c.query(`INSERT INTO customers(organisation_id,display_name,phone_e164,email) VALUES($1,$2,$3,$4)
 ON CONFLICT(organisation_id,phone_e164) DO UPDATE SET display_name=COALESCE(EXCLUDED.display_name,customers.display_name),email=COALESCE(EXCLUDED.email,customers.email),updated_at=NOW()
 RETURNING id,display_name,phone_e164,email,status,preferences,created_at`,[org(req),s.data.displayName??null,s.data.phone??null,s.data.email??null]);
 await c.query('INSERT INTO customer_profile_audit(organisation_id,customer_id,actor_user_id,action,before_state,after_state) VALUES($1,$2,$3,$4,$5,$6)',[org(req),r.rows[0].id,req.auth!.userId,before.rowCount?'UPDATED':'CREATED',before.rowCount?JSON.stringify(before.rows[0]):null,JSON.stringify(r.rows[0])]);
 await c.query('COMMIT');res.status(201).json({data:r.rows[0]});
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
});
customerExperienceRouter.get('/crm/customers',requirePermission('crm:read'),async(req,res)=>{
 const q=z.object({search:z.string().max(100).optional(),limit:z.coerce.number().int().min(1).max(100).default(50),offset:z.coerce.number().int().min(0).default(0)}).safeParse(req.query);
 if(!q.success)return res.status(400).json({error:q.error.flatten()});
 const term=q.data.search?.trim();
 const r=await pool.query(`SELECT c.id,c.display_name,c.phone_e164,c.email,c.status,c.preferences,c.created_at,c.updated_at,
   COALESCE(a.points_balance,0)::bigint AS points_balance,
   (SELECT json_agg(json_build_object('purpose',x.purpose,'granted',x.granted,'captured_at',x.captured_at,'revoked_at',x.revoked_at) ORDER BY x.captured_at DESC) FROM customer_consents x WHERE x.organisation_id=c.organisation_id AND x.customer_id=c.id) AS consents
   FROM customers c LEFT JOIN loyalty_accounts a ON a.customer_id=c.id AND a.organisation_id=c.organisation_id
   WHERE c.organisation_id=$1 AND ($2::text IS NULL OR c.display_name ILIKE '%'||$2||'%' OR c.phone_e164 ILIKE '%'||$2||'%' OR c.email ILIKE '%'||$2||'%')
   ORDER BY c.created_at DESC LIMIT $3 OFFSET $4`,[org(req),term??null,q.data.limit,q.data.offset]);
 res.json({data:r.rows,pagination:{limit:q.data.limit,offset:q.data.offset}});
});
customerExperienceRouter.get('/crm/customers/:customerId',requirePermission('crm:read'),async(req,res)=>{
 const r=await pool.query(`SELECT c.*,COALESCE(a.points_balance,0)::bigint points_balance FROM customers c LEFT JOIN loyalty_accounts a ON a.customer_id=c.id AND a.organisation_id=c.organisation_id WHERE c.id=$1 AND c.organisation_id=$2`,[req.params.customerId,org(req)]);
 if(!r.rowCount)return fail(res,'CUSTOMER_NOT_FOUND','Customer not found',404);
 const [consents,events]=await Promise.all([pool.query('SELECT purpose,granted,policy_version,capture_channel,consent_source,evidence_reference,captured_at,revoked_at FROM customer_consents WHERE customer_id=$1 AND organisation_id=$2 ORDER BY captured_at DESC',[req.params.customerId,org(req)]),pool.query('SELECT event_type,points_delta,source_type,source_reference,expires_at,created_at FROM loyalty_point_events WHERE customer_id=$1 AND organisation_id=$2 ORDER BY created_at DESC LIMIT 100',[req.params.customerId,org(req)])]);
 res.json({data:{...r.rows[0],consents:consents.rows,loyaltyEvents:events.rows}});
});
customerExperienceRouter.patch('/crm/customers/:customerId',requirePermission('crm:manage'),async(req,res)=>{
 const s=parse(z.object({displayName:z.string().trim().min(1).max(120).nullable().optional(),email:z.string().email().nullable().optional(),preferences:z.record(z.unknown()).optional(),status:z.enum(['ACTIVE','INACTIVE']).optional()}),req.body);
 if(!s.success)return res.status(400).json({error:s.error.flatten()});
 const d=s.data;
 const c=await pool.connect();try{await c.query('BEGIN');
 const before=await c.query('SELECT id,display_name,phone_e164,email,status,preferences FROM customers WHERE id=$1 AND organisation_id=$2 FOR UPDATE',[req.params.customerId,org(req)]);
 if(!before.rowCount){await c.query('ROLLBACK');return fail(res,'CUSTOMER_NOT_FOUND','Customer not found',404);}
 const r=await c.query(`UPDATE customers SET display_name=COALESCE($1,display_name),email=COALESCE($2,email),preferences=COALESCE($3,preferences),status=COALESCE($4,status),updated_at=NOW() WHERE id=$5 AND organisation_id=$6 RETURNING id,display_name,phone_e164,email,status,preferences,updated_at`,[d.displayName??null,d.email??null,d.preferences?JSON.stringify(d.preferences):null,d.status??null,req.params.customerId,org(req)]);
 await c.query("INSERT INTO customer_profile_audit(organisation_id,customer_id,actor_user_id,action,before_state,after_state) VALUES($1,$2,$3,'UPDATED',$4,$5)",[org(req),req.params.customerId,req.auth!.userId,JSON.stringify(before.rows[0]),JSON.stringify(r.rows[0])]);
 await c.query('COMMIT');res.json({data:r.rows[0]});
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
});
customerExperienceRouter.post('/crm/customers/:customerId/consents',requirePermission('crm:manage'),async(req,res)=>{
 const s=parse(z.object({purpose:z.enum(['SERVICE_MESSAGES','LOYALTY','MARKETING']),granted:z.boolean(),policyVersion:z.string().trim().min(1).max(40),channel:z.enum(['IN_PERSON','WEB','MOBILE','PHONE','IMPORT']).default('IN_PERSON'),evidenceReference:z.string().max(160).optional()}),req.body);
 if(!s.success)return res.status(400).json({error:s.error.flatten()});
 const c=await pool.query('SELECT id FROM customers WHERE id=$1 AND organisation_id=$2',[req.params.customerId,org(req)]);if(!c.rowCount)return fail(res,'CUSTOMER_NOT_FOUND','Customer not found',404);
 const r=await pool.query(`INSERT INTO customer_consents(organisation_id,customer_id,purpose,granted,policy_version,capture_channel,revoked_at,consent_source,evidence_reference,captured_by)
 VALUES($1,$2,$3,$4,$5,$6,CASE WHEN $4 THEN NULL ELSE NOW() END,'STAFF_CAPTURED',$7,$8) RETURNING id,purpose,granted,policy_version,capture_channel,captured_at,revoked_at`,[org(req),req.params.customerId,s.data.purpose,s.data.granted,s.data.policyVersion,s.data.channel,s.data.evidenceReference??null,req.auth!.userId]);
 res.status(201).json({data:r.rows[0],message:s.data.granted?'Consent captured':'Consent withdrawal recorded'});
});
customerExperienceRouter.post('/crm/sales/:saleId/customer',requirePermission('crm:manage'),async(req,res)=>{
 const s=parse(z.object({customerId:uuid.nullable()}),req.body);if(!s.success)return res.status(400).json({error:s.error.flatten()});
 const c=await pool.connect();try{await c.query('BEGIN');
 const sale=await c.query('SELECT id,customer_id FROM retail_sales WHERE id=$1 AND organisation_id=$2 FOR UPDATE',[req.params.saleId,org(req)]);if(!sale.rowCount){await c.query('ROLLBACK');return fail(res,'SALE_NOT_FOUND','Sale not found',404);}
 if(s.data.customerId){const customer=await c.query("SELECT id FROM customers WHERE id=$1 AND organisation_id=$2 AND status='ACTIVE'",[s.data.customerId,org(req)]);if(!customer.rowCount){await c.query('ROLLBACK');return fail(res,'CUSTOMER_NOT_FOUND','Active customer not found',404);}}
 const r=await c.query('UPDATE retail_sales SET customer_id=$1 WHERE id=$2 AND organisation_id=$3 RETURNING id,customer_id',[s.data.customerId,req.params.saleId,org(req)]);
 await c.query('INSERT INTO customer_sale_link_audit(organisation_id,sale_id,previous_customer_id,new_customer_id,actor_user_id) VALUES($1,$2,$3,$4,$5)',[org(req),req.params.saleId,sale.rows[0].customer_id,s.data.customerId,req.auth!.userId]);
 await c.query('COMMIT');res.json({data:r.rows[0]});
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
});

customerExperienceRouter.post('/crm/loyalty/sales/:saleId/earn',requirePermission('crm:manage'),async(req,res)=>{
 const s=parse(z.object({points:z.number().int().positive().max(1000000),idempotencyKey:z.string().min(8).max(120),expiresAt:z.string().datetime().optional()}),req.body);if(!s.success)return res.status(400).json({error:s.error.flatten()});
 const c=await pool.connect();try{await c.query('BEGIN');
 const sale=await c.query("SELECT s.id,s.customer_id,s.status,u.status customer_status FROM retail_sales s LEFT JOIN customers u ON u.id=s.customer_id AND u.organisation_id=s.organisation_id WHERE s.id=$1 AND s.organisation_id=$2 FOR UPDATE OF s",[req.params.saleId,org(req)]);
 if(!sale.rowCount||sale.rows[0].status!=='COMPLETED'||!sale.rows[0].customer_id||sale.rows[0].customer_status!=='ACTIVE'){await c.query('ROLLBACK');return fail(res,'SALE_NOT_ELIGIBLE','Completed sale with an active attached customer is required',409);}
 const customerId=sale.rows[0].customer_id;
 const loyaltyConsent=await c.query("SELECT granted,revoked_at FROM customer_consents WHERE organisation_id=$1 AND customer_id=$2 AND purpose='LOYALTY' ORDER BY captured_at DESC,id DESC LIMIT 1",[org(req),customerId]);
 if(!loyaltyConsent.rowCount||!loyaltyConsent.rows[0].granted||loyaltyConsent.rows[0].revoked_at){await c.query('ROLLBACK');return fail(res,'LOYALTY_CONSENT_REQUIRED','Current loyalty purpose consent is required before earning points',403);}
 await c.query(`INSERT INTO loyalty_accounts(organisation_id,customer_id,points_balance) VALUES($1,$2,0) ON CONFLICT(customer_id) DO NOTHING`,[org(req),customerId]);
 const account=await c.query('SELECT id,points_balance FROM loyalty_accounts WHERE customer_id=$1 AND organisation_id=$2 FOR UPDATE',[customerId,org(req)]);
 if(!account.rowCount){await c.query('ROLLBACK');return fail(res,'LOYALTY_ACCOUNT_SCOPE_INVALID','Loyalty account belongs to another organisation',409);}
 const existing=await c.query('SELECT id FROM loyalty_point_events WHERE organisation_id=$1 AND idempotency_key=$2',[org(req),s.data.idempotencyKey]);
 if(existing.rowCount){await c.query('ROLLBACK');return fail(res,'DUPLICATE_IDEMPOTENCY_KEY','This loyalty event has already been recorded',409);}
 const event=await c.query(`INSERT INTO loyalty_point_events(organisation_id,loyalty_account_id,customer_id,event_type,points_delta,source_type,source_reference,idempotency_key,expires_at,actor_user_id)
 VALUES($1,$2,$3,'EARN',$4,'RETAIL_SALE',$5,$6,$7,$8) RETURNING *`,[org(req),account.rows[0].id,customerId,s.data.points,req.params.saleId,s.data.idempotencyKey,s.data.expiresAt??null,req.auth!.userId]);
 const balance=await c.query('UPDATE loyalty_accounts SET points_balance=points_balance+$1 WHERE id=$2 AND organisation_id=$3 RETURNING points_balance',[s.data.points,account.rows[0].id,org(req)]);
 await c.query('COMMIT');res.status(201).json({data:event.rows[0],pointsBalance:Number(balance.rows[0].points_balance)});
 }catch(e:any){await c.query('ROLLBACK');if(e?.code==='23505')return fail(res,'DUPLICATE_LOYALTY_EVENT','Sale reward or idempotency key already recorded',409);throw e;}finally{c.release();}
});
customerExperienceRouter.post('/crm/loyalty/customers/:customerId/redeem',requirePermission('crm:manage'),async(req,res)=>{
 const s=parse(z.object({points:z.number().int().positive().max(1000000),reference:z.string().min(2).max(120),idempotencyKey:z.string().min(8).max(120)}),req.body);if(!s.success)return res.status(400).json({error:s.error.flatten()});
 const c=await pool.connect();try{await c.query('BEGIN');
 const a=await c.query("SELECT a.id,a.points_balance FROM loyalty_accounts a JOIN customers u ON u.id=a.customer_id AND u.organisation_id=a.organisation_id WHERE a.customer_id=$1 AND a.organisation_id=$2 AND u.status='ACTIVE' FOR UPDATE",[req.params.customerId,org(req)]);
 if(!a.rowCount){await c.query('ROLLBACK');return fail(res,'LOYALTY_ACCOUNT_NOT_FOUND','Active customer loyalty account not found',404);}
 const loyaltyConsent=await c.query("SELECT granted,revoked_at FROM customer_consents WHERE organisation_id=$1 AND customer_id=$2 AND purpose='LOYALTY' ORDER BY captured_at DESC,id DESC LIMIT 1",[org(req),req.params.customerId]);
 if(!loyaltyConsent.rowCount||!loyaltyConsent.rows[0].granted||loyaltyConsent.rows[0].revoked_at){await c.query('ROLLBACK');return fail(res,'LOYALTY_CONSENT_REQUIRED','Current loyalty purpose consent is required before redemption',403);}
 if(!canRedeemPoints(Number(a.rows[0].points_balance),s.data.points)){await c.query('ROLLBACK');return fail(res,'INSUFFICIENT_POINTS','Available points are insufficient',409);}
 const r=await c.query(`INSERT INTO loyalty_point_events(organisation_id,loyalty_account_id,customer_id,event_type,points_delta,source_type,source_reference,idempotency_key,actor_user_id)
 VALUES($1,$2,$3,'REDEEM',$4,'REDEMPTION',$5,$6,$7) RETURNING *`,[org(req),a.rows[0].id,req.params.customerId,-s.data.points,s.data.reference,s.data.idempotencyKey,req.auth!.userId]);
 const b=await c.query('UPDATE loyalty_accounts SET points_balance=points_balance-$1 WHERE id=$2 AND organisation_id=$3 AND points_balance >= $1 RETURNING points_balance',[s.data.points,a.rows[0].id,org(req)]);if(!b.rowCount){await c.query('ROLLBACK');return fail(res,'INSUFFICIENT_POINTS','Points balance changed; retry',409);}
 await c.query('COMMIT');res.status(201).json({data:r.rows[0],pointsBalance:Number(b.rows[0].points_balance)});
 }catch(e:any){await c.query('ROLLBACK');if(e?.code==='23505')return fail(res,'DUPLICATE_LOYALTY_EVENT','Redemption already recorded',409);throw e;}finally{c.release();}
});
customerExperienceRouter.post('/crm/loyalty/customers/:customerId/refund-reversal',requirePermission('crm:manage'),async(req,res)=>{
 const s=parse(z.object({saleId:uuid,idempotencyKey:z.string().min(8).max(120)}),req.body);if(!s.success)return res.status(400).json({error:s.error.flatten()});
 const c=await pool.connect();try{await c.query('BEGIN');
 const sale=await c.query("SELECT id,status FROM retail_sales WHERE id=$1 AND organisation_id=$2 AND customer_id=$3 FOR UPDATE",[s.data.saleId,org(req),req.params.customerId]);if(!sale.rowCount||!['REFUNDED','VOIDED'].includes(sale.rows[0].status)){await c.query('ROLLBACK');return fail(res,'REFUND_NOT_CONFIRMED','Sale must be refunded or voided before reversing rewards',409);}
 const earned=await c.query("SELECT a.id,e.points_delta FROM loyalty_point_events e JOIN loyalty_accounts a ON a.id=e.loyalty_account_id AND a.organisation_id=e.organisation_id WHERE e.organisation_id=$1 AND e.customer_id=$2 AND e.source_type='RETAIL_SALE' AND e.source_reference=$3 AND e.event_type='EARN'",[org(req),req.params.customerId,s.data.saleId]);
 if(!earned.rowCount){await c.query('ROLLBACK');return fail(res,'EARN_EVENT_NOT_FOUND','No original sale reward found',404);}
 const points=Number(earned.rows[0].points_delta);const a=await c.query('SELECT points_balance FROM loyalty_accounts WHERE id=$1 FOR UPDATE',[earned.rows[0].id]);
 const reversible=Math.min(points,Number(a.rows[0].points_balance));if(reversible<=0){await c.query('ROLLBACK');return fail(res,'REWARD_ALREADY_SPENT','Reward points have already been redeemed; manual policy review is required',409);}
 const reverse=-reversible;const r=await c.query(`INSERT INTO loyalty_point_events(organisation_id,loyalty_account_id,customer_id,event_type,points_delta,source_type,source_reference,idempotency_key,actor_user_id)
 VALUES($1,$2,$3,'REFUND_REVERSAL',$4,'RETAIL_SALE_REFUND',$5,$6,$7) RETURNING *`,[org(req),earned.rows[0].id,req.params.customerId,reverse,s.data.saleId,s.data.idempotencyKey,req.auth!.userId]);
 const b=await c.query('UPDATE loyalty_accounts SET points_balance=points_balance+$1 WHERE id=$2 AND organisation_id=$3 AND points_balance >= $4 RETURNING points_balance',[reverse,earned.rows[0].id,org(req),reversible]);
 await c.query('COMMIT');res.status(201).json({data:r.rows[0],pointsBalance:Number(b.rows[0].points_balance),note:'Points already spent are not converted into a debt or payment obligation.'});
 }catch(e:any){await c.query('ROLLBACK');if(e?.code==='23505')return fail(res,'DUPLICATE_LOYALTY_EVENT','Refund reversal already recorded',409);throw e;}finally{c.release();}
});

customerExperienceRouter.post('/crm/privacy-requests',requirePermission('crm:manage'),async(req,res)=>{
 const s=parse(z.object({customerId:uuid,requestType:z.enum(['ACCESS_EXPORT','RECTIFICATION','ERASURE','RESTRICTION','CONSENT_WITHDRAWAL']),requesterEmail:z.string().email().optional()}),req.body);if(!s.success)return res.status(400).json({error:s.error.flatten()});
 const customer=await pool.query('SELECT id FROM customers WHERE id=$1 AND organisation_id=$2',[s.data.customerId,org(req)]);if(!customer.rowCount)return fail(res,'CUSTOMER_NOT_FOUND','Customer not found',404);
 const hash=(await import('node:crypto')).createHash('sha256').update(`${org(req)}:${s.data.customerId}`).digest('hex');
 const r=await pool.query(`INSERT INTO privacy_requests(requester_ref_hash,request_type,status,organisation_id,customer_id,requester_email,created_by) VALUES($1,$2,'RECEIVED',$3,$4,$5,$6) RETURNING id,request_type,status,created_at`,[hash,s.data.requestType,org(req),s.data.customerId,s.data.requesterEmail??null,req.auth!.userId]);
 res.status(202).json({data:r.rows[0],message:'Privacy request recorded for authorised review. No data was automatically erased.'});
});
customerExperienceRouter.get('/crm/privacy-requests',requirePermission('crm:manage'),async(req,res)=>{
 const r=await pool.query('SELECT id,request_type,status,customer_id,created_at,completed_at,resolution_note FROM privacy_requests WHERE organisation_id=$1 ORDER BY created_at DESC LIMIT 100',[org(req)]);res.json({data:r.rows});
});
customerExperienceRouter.post('/crm/segments',requirePermission('crm:manage'),async(req,res)=>{
 const s=parse(z.object({name:z.string().trim().min(2).max(100),criteria:z.object({minPoints:z.number().int().nonnegative().optional(),status:z.enum(['ACTIVE','INACTIVE']).optional(),marketingConsent:z.boolean().optional()})}),req.body);if(!s.success)return res.status(400).json({error:s.error.flatten()});
 const r=await pool.query('INSERT INTO customer_segments(organisation_id,name,criteria,created_by) VALUES($1,$2,$3,$4) RETURNING *',[org(req),s.data.name,JSON.stringify(s.data.criteria),req.auth!.userId]);res.status(201).json({data:r.rows[0]});
});
customerExperienceRouter.get('/crm/segments/:segmentId/eligible-customers',requirePermission('crm:read'),async(req,res)=>{
 const s=await pool.query('SELECT criteria FROM customer_segments WHERE id=$1 AND organisation_id=$2 AND active=TRUE',[req.params.segmentId,org(req)]);if(!s.rowCount)return fail(res,'SEGMENT_NOT_FOUND','Segment not found',404);
 const criteria=s.rows[0].criteria??{};const r=await pool.query(`SELECT c.id,c.display_name,c.email,c.phone_e164,COALESCE(a.points_balance,0) points_balance FROM customers c LEFT JOIN loyalty_accounts a ON a.customer_id=c.id AND a.organisation_id=c.organisation_id WHERE c.organisation_id=$1 AND c.status=$2 AND COALESCE(a.points_balance,0)>=$3 AND ($4::boolean IS FALSE OR (SELECT x.granted AND x.revoked_at IS NULL FROM customer_consents x WHERE x.organisation_id=c.organisation_id AND x.customer_id=c.id AND x.purpose='MARKETING' ORDER BY x.captured_at DESC,x.id DESC LIMIT 1) IS TRUE)
 `,[org(req),criteria.status??'ACTIVE',criteria.minPoints??0,criteria.marketingConsent===true]);res.json({data:r.rows,eligibleCount:r.rowCount,notice:'Marketing activation and message dispatch require separate purpose consent and approved provider controls.'});
});


// Consumer discovery is public read-only and fail-closed; no alcohol purchase, stock or order API is exposed.
export const consumerDiscoveryRouter = Router();
consumerDiscoveryRouter.get('/consumer/discovery',async(req,res)=>{
 const flag=process.env.CONSUMER_DISCOVERY_ENABLED==='true';if(!flag)return res.json({enabled:false,data:[],reason:'FEATURE_FLAG_DISABLED'});
 const jurisdiction=typeof req.query.jurisdiction==='string'?req.query.jurisdiction:'';if(!jurisdiction)return fail(res,'JURISDICTION_REQUIRED','A jurisdiction code is required');
 const r=await pool.query(`SELECT l.id,l.public_name,l.public_address,l.public_hours FROM consumer_public_listings l JOIN consumer_discovery_settings s ON s.organisation_id=l.organisation_id JOIN consumer_publication_approvals a ON a.listing_id=l.id AND a.jurisdiction_code=$1 AND a.approved=TRUE WHERE l.status='PUBLISHED' AND s.discovery_enabled=TRUE AND s.legal_review_reference IS NOT NULL AND a.legal_reference=s.legal_review_reference ORDER BY l.public_name`,[jurisdiction]);
 res.json({enabled:true,data:r.rows,capabilities:{discovery:true,inventory:false,pricing:false,orders:false,bookings:false,alcoholPurchase:false}});
});
