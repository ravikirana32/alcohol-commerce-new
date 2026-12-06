import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { authenticate } from '../middleware/authenticate.js';
import { requirePermission } from '../middleware/requirePermission.js';

export const platformRouter = Router();
const admin = [authenticate, requirePermission('platform:manage')] as const;
const fail = (res: any, code: string, message: string, status = 400) => res.status(status).json({ error: { code, message } });
const uuid = z.string().uuid();
const reasonSchema = z.string().trim().min(8).max(500);

platformRouter.get('/operating-modes', (_req, res) => {
  res.json({ data: [
    { code: 'RETAIL_ONLY', label: 'Retail-only', capabilities: ['PACKAGED_SALES'] },
    { code: 'BAR_ONLY', label: 'Bar-only', capabilities: ['ON_PREMISE_PEG_SALES'] },
    { code: 'HYBRID', label: 'Hybrid', capabilities: ['PACKAGED_SALES', 'ON_PREMISE_PEG_SALES'] }
  ], note: 'Actual capabilities must be validated against the outlet licence profile.' });
});

// Defense in depth: only a current database-backed platform administrator may administer tenants.
platformRouter.use(...admin, (req: any, res, next) => {
  if (req.auth?.isPlatformAdmin !== true || req.auth?.organisationId !== null) {
    return fail(res, 'PLATFORM_ADMIN_REQUIRED', 'Platform administrator access is required', 403);
  }
  next();
});

platformRouter.get('/tenants', async (req, res) => {
  const parsed = z.object({ status: z.enum(['PENDING','ACTIVE','SUSPENDED','CLOSED']).optional(), q: z.string().trim().max(120).optional(), limit: z.coerce.number().int().min(1).max(100).default(50), offset: z.coerce.number().int().min(0).default(0) }).safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', details: parsed.error.flatten() } });
  const { status, q, limit, offset } = parsed.data;
  const result = await pool.query(`SELECT o.id,o.legal_name,o.display_name,o.organisation_type,o.status,o.country_code,o.created_at,
      s.id AS subscription_id,s.status AS subscription_status,p.plan_code,p.name AS plan_name,s.starts_at,s.ends_at
    FROM organisations o
    LEFT JOIN LATERAL (SELECT * FROM tenant_subscriptions ts WHERE ts.organisation_id=o.id ORDER BY ts.starts_at DESC LIMIT 1) s ON TRUE
    LEFT JOIN subscription_plans p ON p.id=s.plan_id
    WHERE o.organisation_type <> 'PLATFORM' AND ($1::text IS NULL OR o.status=$1)
      AND ($2::text IS NULL OR o.display_name ILIKE '%'||$2||'%' OR o.legal_name ILIKE '%'||$2||'%')
    ORDER BY o.created_at DESC LIMIT $3 OFFSET $4`, [status ?? null, q ?? null, limit, offset]);
  return res.json({ data: result.rows, pagination: { limit, offset, returned: result.rowCount } });
});

platformRouter.get('/tenants/:organisationId/members', async (req, res) => {
  if (!uuid.safeParse(req.params.organisationId).success) return fail(res, 'INVALID_TENANT_ID', 'Tenant ID must be a UUID');
  const tenant = await pool.query("SELECT id FROM organisations WHERE id=$1 AND organisation_type<>'PLATFORM'", [req.params.organisationId]);
  if (!tenant.rowCount) return fail(res, 'TENANT_NOT_FOUND', 'Tenant not found', 404);
  const members = await pool.query(`SELECT u.id,u.email,u.display_name,u.status account_status,
      m.role_code,m.status membership_status,m.created_at,
      COALESCE((SELECT json_agg(ua.outlet_id ORDER BY ua.outlet_id)
        FROM user_outlet_access ua JOIN outlets o ON o.id=ua.outlet_id
        WHERE ua.user_id=u.id AND o.organisation_id=m.organisation_id),'[]'::json) outlet_ids
    FROM organisation_memberships m JOIN users u ON u.id=m.user_id
    WHERE m.organisation_id=$1 ORDER BY m.created_at DESC`, [req.params.organisationId]);
  return res.json({ data: members.rows });
});

platformRouter.post('/tenants', async (req: any, res) => {
  const parsed = z.object({ legalName:z.string().trim().min(2).max(200), displayName:z.string().trim().min(2).max(160), organisationType:z.enum(['RETAILER','BAR_OPERATOR','BRAND','DISTRIBUTOR']), countryCode:z.string().length(2).default('IN'), reason:reasonSchema, planCode:z.string().trim().min(2).max(40).optional() }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error:{code:'VALIDATION_ERROR',details:parsed.error.flatten()} });
  const d=parsed.data; const client=await pool.connect();
  try {
    await client.query('BEGIN');
    const created=await client.query(`INSERT INTO organisations(legal_name,display_name,organisation_type,country_code,status)
      VALUES($1,$2,$3,$4,'PENDING') RETURNING id,legal_name,display_name,organisation_type,country_code,status,created_at`,[d.legalName,d.displayName,d.organisationType,d.countryCode.toUpperCase()]);
    const org=created.rows[0]; let subscription=null;
    if(d.planCode){
      const plan=await client.query('SELECT id,plan_code,name FROM subscription_plans WHERE plan_code=$1 AND active=TRUE',[d.planCode]);
      if(!plan.rowCount){await client.query('ROLLBACK');return fail(res,'PLAN_NOT_AVAILABLE','The requested subscription plan is not active',422);}
      const sub=await client.query(`INSERT INTO tenant_subscriptions(organisation_id,plan_id,status,starts_at,metadata)
        VALUES($1,$2,'trial',NOW(),$3) RETURNING id,status,starts_at,ends_at`,[org.id,plan.rows[0].id,{provisionedBy:'platform',billingCollectionEnabled:false}]);
      subscription={...sub.rows[0],planCode:plan.rows[0].plan_code,planName:plan.rows[0].name};
    }
    await client.query(`INSERT INTO platform_tenant_lifecycle_events(organisation_id,actor_user_id,event_type,reason,before_state,after_state)
      VALUES($1,$2,'TENANT_PROVISIONED',$3,'{}'::jsonb,$4)`,[org.id,req.auth.userId,d.reason,{status:'PENDING',organisationType:d.organisationType,planCode:d.planCode??null}]);
    await client.query(`INSERT INTO audit_events(organisation_id,actor_user_id,event_type,entity_type,entity_id,reason,metadata)
      VALUES($1,$2,'TENANT_PROVISIONED','ORGANISATION',$1,$3,$4)`,[org.id,req.auth.userId,d.reason,{organisationType:d.organisationType,planCode:d.planCode??null}]);
    await client.query('COMMIT');
    return res.status(201).json({data:{...org,subscription},message:'Tenant provisioned in PENDING status. No regulated outlet or payment capability is activated.'});
  } catch(error){await client.query('ROLLBACK');throw error;} finally{client.release();}
});

platformRouter.patch('/tenants/:organisationId/status', async (req: any,res) => {
  if(!uuid.safeParse(req.params.organisationId).success)return fail(res,'INVALID_TENANT_ID','Tenant ID must be a UUID');
  const parsed=z.object({status:z.enum(['ACTIVE','SUSPENDED','CLOSED']),reason:reasonSchema}).strict().safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:{code:'VALIDATION_ERROR',details:parsed.error.flatten()}});
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const current=await client.query(`SELECT id,status,organisation_type FROM organisations WHERE id=$1 AND organisation_type<>'PLATFORM' FOR UPDATE`,[req.params.organisationId]);
    if(!current.rowCount){await client.query('ROLLBACK');return fail(res,'TENANT_NOT_FOUND','Tenant not found',404);}
    const before=current.rows[0]; const target=parsed.data.status;
    const allowed:Record<string,string[]>={PENDING:['ACTIVE','SUSPENDED','CLOSED'],ACTIVE:['SUSPENDED','CLOSED'],SUSPENDED:['ACTIVE','CLOSED'],CLOSED:[]};
    if(!allowed[before.status]?.includes(target)){await client.query('ROLLBACK');return fail(res,'INVALID_TENANT_TRANSITION',`Cannot transition tenant from ${before.status} to ${target}`,409);}
    const updated=await client.query('UPDATE organisations SET status=$1,updated_at=NOW() WHERE id=$2 RETURNING id,status,updated_at',[target,before.id]);
    const eventType=target==='ACTIVE'?(before.status==='SUSPENDED'?'TENANT_REACTIVATED':'TENANT_ACTIVATED'):target==='SUSPENDED'?'TENANT_SUSPENDED':'TENANT_CLOSED';
    await client.query(`INSERT INTO platform_tenant_lifecycle_events(organisation_id,actor_user_id,event_type,reason,before_state,after_state) VALUES($1,$2,$3,$4,$5,$6)`,[before.id,req.auth.userId,eventType,parsed.data.reason,{status:before.status},{status:target}]);
    await client.query(`INSERT INTO audit_events(organisation_id,actor_user_id,event_type,entity_type,entity_id,reason,metadata) VALUES($1,$2,$3,'ORGANISATION',$1,$4,$5)`,[before.id,req.auth.userId,eventType,parsed.data.reason,{previousStatus:before.status,status:target}]);
    await client.query('COMMIT'); return res.json({data:updated.rows[0]});
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
});

platformRouter.get('/plans', async (_req,res)=>{
  const result=await pool.query(`SELECT id,plan_code,name,description,currency,billing_interval,amount_minor,limits,entitlements,active,updated_at FROM subscription_plans ORDER BY plan_code`);
  return res.json({data:result.rows});
});

platformRouter.post('/plans', async (req,res)=>{
  const parsed=z.object({planCode:z.string().trim().regex(/^[A-Z0-9_-]{2,40}$/),name:z.string().trim().min(2).max(100),description:z.string().max(500).optional(),currency:z.string().length(3).default('INR'),billingInterval:z.enum(['MONTHLY','YEARLY','ONE_TIME']).default('MONTHLY'),amountMinor:z.number().int().min(0).max(1000000000).default(0),limits:z.record(z.string(),z.number().int().min(0)).default({}),entitlements:z.record(z.string(),z.boolean()).default({}),reason:reasonSchema}).strict().safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:{code:'VALIDATION_ERROR',details:parsed.error.flatten()}});
  const d=parsed.data; const client=await pool.connect();
  try{await client.query('BEGIN');const result=await client.query(`INSERT INTO subscription_plans(plan_code,name,description,currency,billing_interval,amount_minor,limits,entitlements,active)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,TRUE) RETURNING id,plan_code,name,description,currency,billing_interval,amount_minor,limits,entitlements,active`,[d.planCode,d.name,d.description??null,d.currency.toUpperCase(),d.billingInterval,d.amountMinor,d.limits,d.entitlements]);
    await client.query(`INSERT INTO audit_events(organisation_id,actor_user_id,event_type,entity_type,entity_id,reason,metadata) VALUES(NULL,$1,'SUBSCRIPTION_PLAN_CREATED','SUBSCRIPTION_PLAN',$2,$3,$4)`,[req.auth!.userId,result.rows[0].id,d.reason,{planCode:d.planCode,amountMinor:d.amountMinor,billingInterval:d.billingInterval}]);
    await client.query('COMMIT');return res.status(201).json({data:result.rows[0],message:'Plan created. No payment is collected by this operation.'});
  }catch(error:any){await client.query('ROLLBACK');if(error?.code==='23505')return fail(res,'PLAN_CODE_EXISTS','A plan with this code already exists',409);throw error;}finally{client.release();}
});

platformRouter.patch('/plans/:planId', async (req,res)=>{
  if(!uuid.safeParse(req.params.planId).success)return fail(res,'INVALID_PLAN_ID','Plan ID must be a UUID');
  const parsed=z.object({name:z.string().trim().min(2).max(100).optional(),description:z.string().max(500).nullable().optional(),amountMinor:z.number().int().min(0).max(1000000000).optional(),limits:z.record(z.string(),z.number().int().min(0)).optional(),entitlements:z.record(z.string(),z.boolean()).optional(),active:z.boolean().optional(),reason:reasonSchema}).strict().refine(v=>Object.keys(v).some(k=>k!=='reason')).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:{code:'VALIDATION_ERROR',details:parsed.error.flatten()}});
  const d=parsed.data;const client=await pool.connect();
  try{await client.query('BEGIN');const result=await client.query(`UPDATE subscription_plans SET name=COALESCE($1,name),description=CASE WHEN $2::boolean THEN $3 ELSE description END,amount_minor=COALESCE($4,amount_minor),limits=COALESCE($5,limits),entitlements=COALESCE($6,entitlements),active=COALESCE($7,active),updated_at=NOW() WHERE id=$8 RETURNING id,plan_code,name,description,amount_minor,limits,entitlements,active,updated_at`,[d.name??null,Object.hasOwn(d,'description'),d.description??null,d.amountMinor??null,d.limits??null,d.entitlements??null,d.active??null,req.params.planId]);
    if(!result.rowCount){await client.query('ROLLBACK');return fail(res,'PLAN_NOT_FOUND','Subscription plan not found',404);}
    await client.query(`INSERT INTO audit_events(organisation_id,actor_user_id,event_type,entity_type,entity_id,reason,metadata) VALUES(NULL,$1,'SUBSCRIPTION_PLAN_UPDATED','SUBSCRIPTION_PLAN',$2,$3,$4)`,[req.auth!.userId,result.rows[0].id,d.reason,{planCode:result.rows[0].plan_code,changedFields:Object.keys(d).filter(k=>k!=='reason')}]);
    await client.query('COMMIT');return res.json({data:result.rows[0]});
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
});

platformRouter.post('/tenants/:organisationId/subscription', async(req:any,res)=>{
  if(!uuid.safeParse(req.params.organisationId).success)return fail(res,'INVALID_TENANT_ID','Tenant ID must be a UUID');
  const parsed=z.object({planCode:z.string().trim().min(2).max(40),status:z.enum(['trial','active','past_due','cancelled']).default('trial'),reason:reasonSchema}).strict().safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:{code:'VALIDATION_ERROR',details:parsed.error.flatten()}});
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const org=await client.query("SELECT id FROM organisations WHERE id=$1 AND organisation_type<>'PLATFORM' FOR UPDATE",[req.params.organisationId]);
    if(!org.rowCount){await client.query('ROLLBACK');return fail(res,'TENANT_NOT_FOUND','Tenant not found',404);}
    const plan=await client.query('SELECT id,plan_code,name FROM subscription_plans WHERE plan_code=$1 AND active=TRUE',[parsed.data.planCode]);
    if(!plan.rowCount){await client.query('ROLLBACK');return fail(res,'PLAN_NOT_AVAILABLE','The requested subscription plan is not active',422);}
    await client.query("UPDATE tenant_subscriptions SET status='cancelled',cancelled_at=NOW(),updated_at=NOW() WHERE organisation_id=$1 AND status IN ('trial','active','past_due')",[org.rows[0].id]);
    const sub=await client.query(`INSERT INTO tenant_subscriptions(organisation_id,plan_id,status,starts_at,metadata) VALUES($1,$2,$3,NOW(),$4) RETURNING id,status,starts_at,ends_at`,[org.rows[0].id,plan.rows[0].id,parsed.data.status,{billingCollectionEnabled:false}]);
    await client.query(`INSERT INTO platform_tenant_lifecycle_events(organisation_id,actor_user_id,event_type,reason,before_state,after_state) VALUES($1,$2,'SUBSCRIPTION_ASSIGNED',$3,'{}'::jsonb,$4)`,[org.rows[0].id,req.auth.userId,parsed.data.reason,{planCode:plan.rows[0].plan_code,status:parsed.data.status}]);
    await client.query(`INSERT INTO audit_events(organisation_id,actor_user_id,event_type,entity_type,entity_id,reason,metadata) VALUES($1,$2,'SUBSCRIPTION_ASSIGNED','SUBSCRIPTION',$3,$4,$5)`,[org.rows[0].id,req.auth.userId,sub.rows[0].id,parsed.data.reason,{planCode:plan.rows[0].plan_code,status:parsed.data.status,billingCollectionEnabled:false}]);
    await client.query('COMMIT');return res.status(201).json({data:{...sub.rows[0],planCode:plan.rows[0].plan_code,planName:plan.rows[0].name},message:'Subscription assigned without payment collection.'});
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
});
