import { Router } from 'express';
import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { authenticate } from '../middleware/authenticate.js';
import { requirePermission } from '../middleware/requirePermission.js';

export const platformRouter = Router();
const admin = [authenticate, requirePermission('platform:manage')] as const;
const fail = (res: any, code: string, message: string, status = 400) => res.status(status).json({ error: { code, message } });
const uuid = z.string().uuid();
const reasonSchema = z.string().trim().min(8).max(500);
function currencyFractionDigits(currency: string): number | null {
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency: currency.toUpperCase() })
      .resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return null;
  }
}
const planLimitsSchema = z.record(z.string(), z.number().int().min(0))
  .refine((value) => Object.keys(value).every((key) => ['outlets', 'members', 'products', 'product_variants'].includes(key)),
    'Supported limit keys: outlets, members, products, product_variants');
const planEntitlementsSchema = z.record(z.string(), z.boolean())
  .refine((value) => Object.keys(value).every((key) => ['brand_portal', 'distributor_portal', 'trade_portal'].includes(key)),
    'Supported entitlement keys: brand_portal, distributor_portal, trade_portal');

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

platformRouter.get('/overview', async (_req, res) => {
  const [tenants, brands, distributors, trade] = await Promise.all([
    pool.query(`SELECT COUNT(*)::int total,
        COUNT(*) FILTER (WHERE status='ACTIVE')::int active,
        COUNT(*) FILTER (WHERE status='PENDING')::int pending
      FROM organisations WHERE organisation_type<>'PLATFORM'`),
    pool.query(`SELECT
        (SELECT COUNT(*)::int FROM brand_profiles WHERE verification_status='PENDING') pending_profiles,
        (SELECT COUNT(*)::int FROM brand_campaigns WHERE status='SUBMITTED') submitted_campaigns`),
    pool.query(`SELECT COUNT(*)::int pending_profiles
      FROM distributor_profiles WHERE verification_status='PENDING'`),
    pool.query(`SELECT
        (SELECT COUNT(*)::int FROM trade_relationships WHERE status='PENDING') pending_relationships,
        (SELECT COUNT(*)::int FROM trade_orders WHERE status='SUBMITTED') submitted_orders`)
  ]);
  return res.json({ data: {
    tenants: tenants.rows[0],
    brands: brands.rows[0],
    distributors: distributors.rows[0],
    trade: trade.rows[0]
  } });
});

platformRouter.get('/tenants', async (req, res) => {
  const parsed = z.object({ status: z.enum(['PENDING','ACTIVE','SUSPENDED','CLOSED']).optional(), q: z.string().trim().max(120).optional(), limit: z.coerce.number().int().min(1).max(100).default(50), offset: z.coerce.number().int().min(0).default(0) }).safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', details: parsed.error.flatten() } });
  const { status, q, limit, offset } = parsed.data;
  const [result, count] = await Promise.all([
    pool.query(`SELECT o.id,o.legal_name,o.display_name,o.organisation_type,o.status,o.country_code,o.created_at,
        s.id AS subscription_id,s.status AS subscription_status,p.plan_code,p.name AS plan_name,s.starts_at,s.ends_at
      FROM organisations o
      LEFT JOIN LATERAL (SELECT * FROM tenant_subscriptions ts WHERE ts.organisation_id=o.id ORDER BY ts.starts_at DESC LIMIT 1) s ON TRUE
      LEFT JOIN subscription_plans p ON p.id=s.plan_id
      WHERE o.organisation_type <> 'PLATFORM' AND ($1::text IS NULL OR o.status=$1)
        AND ($2::text IS NULL OR o.display_name ILIKE '%'||$2||'%' OR o.legal_name ILIKE '%'||$2||'%')
      ORDER BY o.created_at DESC LIMIT $3 OFFSET $4`, [status ?? null, q ?? null, limit, offset]),
    pool.query(`SELECT COUNT(*)::int total FROM organisations o
      WHERE o.organisation_type <> 'PLATFORM' AND ($1::text IS NULL OR o.status=$1)
        AND ($2::text IS NULL OR o.display_name ILIKE '%'||$2||'%' OR o.legal_name ILIKE '%'||$2||'%')`, [status ?? null, q ?? null])
  ]);
  return res.json({ data: result.rows, pagination: { limit, offset, returned: result.rowCount, total: count.rows[0].total } });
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

platformRouter.get('/tenants/:organisationId/outlets', async (req, res) => {
  if (!uuid.safeParse(req.params.organisationId).success) return fail(res, 'INVALID_TENANT_ID', 'Tenant ID must be a UUID');
  const tenant = await pool.query("SELECT id FROM organisations WHERE id=$1 AND organisation_type<>'PLATFORM'", [req.params.organisationId]);
  if (!tenant.rowCount) return fail(res, 'TENANT_NOT_FOUND', 'Tenant not found', 404);
  const outlets = await pool.query(
    'SELECT id,outlet_code,name,status FROM outlets WHERE organisation_id=$1 ORDER BY name',
    [req.params.organisationId]
  );
  return res.json({ data: outlets.rows });
});

platformRouter.patch('/tenants/:organisationId/members/:userId', async (req: any, res) => {
  if (!uuid.safeParse(req.params.organisationId).success || !uuid.safeParse(req.params.userId).success) {
    return fail(res, 'INVALID_MEMBER_ID', 'Tenant and user IDs must be UUIDs');
  }
  const parsed = z.object({
    roleCode: z.string().trim().min(2).max(64).optional(),
    status: z.enum(['ACTIVE', 'SUSPENDED', 'REVOKED']).optional(),
    reason: reasonSchema
  }).strict().refine((value) => Object.keys(value).some((key) => key !== 'reason')).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', details: parsed.error.flatten() } });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const tenant = await client.query(
      "SELECT id,organisation_type FROM organisations WHERE id=$1 AND organisation_type<>'PLATFORM' FOR UPDATE",
      [req.params.organisationId]
    );
    if (!tenant.rowCount) {
      await client.query('ROLLBACK');
      return fail(res, 'TENANT_NOT_FOUND', 'Tenant not found', 404);
    }

    const rolesByType: Record<string, string[]> = {
      RETAILER: ['RETAIL_OWNER', 'RETAIL_MANAGER', 'CASHIER', 'OUTLET_MANAGER', 'AUDITOR'],
      BAR_OPERATOR: ['BAR_OWNER', 'BAR_MANAGER', 'BARTENDER', 'OUTLET_MANAGER', 'AUDITOR'],
      BRAND: ['BRAND_ADMIN', 'BRAND_ANALYST', 'AUDITOR'],
      DISTRIBUTOR: ['DISTRIBUTOR_ADMIN', 'SALES_REP', 'AUDITOR']
    };
    if (parsed.data.roleCode && !rolesByType[tenant.rows[0].organisation_type]?.includes(parsed.data.roleCode)) {
      await client.query('ROLLBACK');
      return fail(res, 'ROLE_NOT_AVAILABLE', 'That role is not available for this tenant type', 422);
    }

    const member = await client.query(
      `SELECT m.user_id,m.role_code,m.status,u.is_platform_admin
         FROM organisation_memberships m JOIN users u ON u.id=m.user_id
        WHERE m.user_id=$1 AND m.organisation_id=$2 FOR UPDATE`,
      [req.params.userId, req.params.organisationId]
    );
    if (!member.rowCount) {
      await client.query('ROLLBACK');
      return fail(res, 'MEMBERSHIP_NOT_FOUND', 'Tenant membership not found', 404);
    }
    if (member.rows[0].is_platform_admin) {
      await client.query('ROLLBACK');
      return fail(res, 'PLATFORM_ACCOUNT_PROTECTED', 'Platform administrator accounts cannot be changed here', 403);
    }

    const adminRoles = ['RETAIL_OWNER', 'BAR_OWNER', 'BRAND_ADMIN', 'DISTRIBUTOR_ADMIN'];
    const nextRole = parsed.data.roleCode ?? member.rows[0].role_code;
    const nextStatus = parsed.data.status ?? member.rows[0].status;
    if (adminRoles.includes(member.rows[0].role_code)
      && (!adminRoles.includes(nextRole) || nextStatus !== 'ACTIVE')
      && member.rows[0].status === 'ACTIVE') {
      const activeAdmins = await client.query(
        `SELECT COUNT(*)::int AS count FROM organisation_memberships
          WHERE organisation_id=$1 AND status='ACTIVE' AND role_code=ANY($2::text[])`,
        [req.params.organisationId, adminRoles.filter((role) => rolesByType[tenant.rows[0].organisation_type]?.includes(role))]
      );
      if (activeAdmins.rows[0].count <= 1) {
        await client.query('ROLLBACK');
        return fail(res, 'LAST_TENANT_ADMIN_PROTECTED', 'The last active tenant administrator cannot be demoted, suspended or revoked', 409);
      }
    }

    const updated = await client.query(
      `UPDATE organisation_memberships SET role_code=$1,status=$2
        WHERE user_id=$3 AND organisation_id=$4 RETURNING user_id,organisation_id,role_code,status`,
      [nextRole, nextStatus, req.params.userId, req.params.organisationId]
    );
    await client.query(
      `INSERT INTO audit_events(organisation_id,actor_user_id,event_type,entity_type,entity_id,reason,metadata)
       VALUES($1,$2,'PLATFORM_MEMBER_UPDATED','USER_MEMBERSHIP',$3,$4,$5)`,
      [req.params.organisationId, req.auth.userId, req.params.userId, parsed.data.reason,
        { previousRole: member.rows[0].role_code, previousStatus: member.rows[0].status, roleCode: nextRole, status: nextStatus }]
    );
    await client.query('COMMIT');
    return res.json({ data: updated.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
});

platformRouter.put('/tenants/:organisationId/members/:userId/outlets', async (req: any, res) => {
  if (!uuid.safeParse(req.params.organisationId).success || !uuid.safeParse(req.params.userId).success) {
    return fail(res, 'INVALID_MEMBER_ID', 'Tenant and user IDs must be UUIDs');
  }
  const parsed = z.object({ outletIds: z.array(uuid).max(100), reason: reasonSchema }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', details: parsed.error.flatten() } });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const tenant = await client.query(
      "SELECT id FROM organisations WHERE id=$1 AND organisation_type<>'PLATFORM' FOR UPDATE",
      [req.params.organisationId]
    );
    if (!tenant.rowCount) {
      await client.query('ROLLBACK');
      return fail(res, 'TENANT_NOT_FOUND', 'Tenant not found', 404);
    }
    const membership = await client.query(
      `SELECT user_id FROM organisation_memberships
        WHERE user_id=$1 AND organisation_id=$2 AND status='ACTIVE' FOR UPDATE`,
      [req.params.userId, req.params.organisationId]
    );
    if (!membership.rowCount) {
      await client.query('ROLLBACK');
      return fail(res, 'ACTIVE_MEMBERSHIP_REQUIRED', 'An active tenant membership is required', 409);
    }
    const uniqueOutletIds = [...new Set(parsed.data.outletIds)];
    if (uniqueOutletIds.length !== parsed.data.outletIds.length) {
      await client.query('ROLLBACK');
      return fail(res, 'DUPLICATE_OUTLET_ID', 'Outlet access list cannot contain duplicates');
    }
    if (uniqueOutletIds.length) {
      const outlets = await client.query(
        'SELECT id FROM outlets WHERE organisation_id=$1 AND id=ANY($2::uuid[])',
        [req.params.organisationId, uniqueOutletIds]
      );
      if (outlets.rowCount !== uniqueOutletIds.length) {
        await client.query('ROLLBACK');
        return fail(res, 'INVALID_OUTLET_SCOPE', 'Every outlet must belong to the selected tenant');
      }
    }
    await client.query(
      'DELETE FROM user_outlet_access WHERE user_id=$1 AND outlet_id IN (SELECT id FROM outlets WHERE organisation_id=$2)',
      [req.params.userId, req.params.organisationId]
    );
    for (const outletId of uniqueOutletIds) {
      await client.query('INSERT INTO user_outlet_access(user_id,outlet_id) VALUES($1,$2) ON CONFLICT DO NOTHING',
        [req.params.userId, outletId]);
    }
    await client.query(
      `INSERT INTO audit_events(organisation_id,actor_user_id,event_type,entity_type,entity_id,reason,metadata)
       VALUES($1,$2,'PLATFORM_MEMBER_OUTLETS_UPDATED','USER_MEMBERSHIP',$3,$4,$5)`,
      [req.params.organisationId, req.auth.userId, req.params.userId, parsed.data.reason, { outletIds: uniqueOutletIds }]
    );
    await client.query('COMMIT');
    return res.json({ data: { userId: req.params.userId, outletIds: uniqueOutletIds } });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
});

platformRouter.get('/tenants/:organisationId/invitations', async (req, res) => {
  if (!uuid.safeParse(req.params.organisationId).success) return fail(res, 'INVALID_TENANT_ID', 'Tenant ID must be a UUID');
  const tenant = await pool.query("SELECT id FROM organisations WHERE id=$1 AND organisation_type<>'PLATFORM'", [req.params.organisationId]);
  if (!tenant.rowCount) return fail(res, 'TENANT_NOT_FOUND', 'Tenant not found', 404);
  const invitations = await pool.query(`SELECT id,email,display_name,role_code,status,expires_at,created_at
    FROM organisation_invitations WHERE organisation_id=$1 ORDER BY created_at DESC LIMIT 100`, [req.params.organisationId]);
  return res.json({ data: invitations.rows });
});

platformRouter.get('/tenants/:organisationId/audit-events', async (req, res) => {
  if (!uuid.safeParse(req.params.organisationId).success) return fail(res, 'INVALID_TENANT_ID', 'Tenant ID must be a UUID');
  const tenant = await pool.query("SELECT id FROM organisations WHERE id=$1 AND organisation_type<>'PLATFORM'", [req.params.organisationId]);
  if (!tenant.rowCount) return fail(res, 'TENANT_NOT_FOUND', 'Tenant not found', 404);
  const events = await pool.query(`SELECT id,actor_user_id,event_type,entity_type,entity_id,reason,metadata,occurred_at
    FROM audit_events WHERE organisation_id=$1
      AND entity_type IN ('ORGANISATION','SUBSCRIPTION','ORGANISATION_INVITATION','USER_MEMBERSHIP','SAAS_BILLING_INVOICE','MANUAL_PAYMENT_EVIDENCE','PLATFORM_SUPPORT_CASE')
    ORDER BY occurred_at DESC LIMIT 100`, [req.params.organisationId]);
  return res.json({ data: events.rows });
});

platformRouter.post('/tenants/:organisationId/admin-invitations', async (req: any, res) => {
  if (!uuid.safeParse(req.params.organisationId).success) return fail(res, 'INVALID_TENANT_ID', 'Tenant ID must be a UUID');
  const parsed = z.object({
    email: z.string().email().max(254).transform((value) => value.toLowerCase()),
    displayName: z.string().trim().min(2).max(100),
    expiresInHours: z.number().int().min(1).max(168).default(72),
    reason: reasonSchema
  }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', details: parsed.error.flatten() } });

  const token = randomBytes(32).toString('base64url');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const expiresAt = new Date(Date.now() + parsed.data.expiresInHours * 60 * 60 * 1000);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const tenant = await client.query(`SELECT id,organisation_type FROM organisations
      WHERE id=$1 AND organisation_type<>'PLATFORM' FOR UPDATE`, [req.params.organisationId]);
    if (!tenant.rowCount) {
      await client.query('ROLLBACK');
      return fail(res, 'TENANT_NOT_FOUND', 'Tenant not found', 404);
    }

    const roleByOrganisationType: Record<string, string> = {
      RETAILER: 'RETAIL_OWNER',
      BAR_OPERATOR: 'BAR_OWNER',
      BRAND: 'BRAND_ADMIN',
      DISTRIBUTOR: 'DISTRIBUTOR_ADMIN'
    };
    const roleCode = roleByOrganisationType[tenant.rows[0].organisation_type];
    if (!roleCode) {
      await client.query('ROLLBACK');
      return fail(res, 'TENANT_ADMIN_ROLE_UNAVAILABLE', 'No tenant administrator role is defined for this organisation type', 422);
    }

    const existingUser = await client.query('SELECT id,status,is_platform_admin FROM users WHERE email=$1 FOR UPDATE', [parsed.data.email]);
    if (existingUser.rowCount) {
      if (existingUser.rows[0].status !== 'ACTIVE' || existingUser.rows[0].is_platform_admin) {
        await client.query('ROLLBACK');
        return fail(res, 'USER_NOT_ELIGIBLE', 'This account cannot accept a tenant administrator invitation', 409);
      }
      const membership = await client.query('SELECT 1 FROM organisation_memberships WHERE user_id=$1 AND organisation_id=$2', [existingUser.rows[0].id, tenant.rows[0].id]);
      if (membership.rowCount) {
        await client.query('ROLLBACK');
        return fail(res, 'MEMBERSHIP_EXISTS', 'This user already has a membership in the tenant', 409);
      }
    }

    await client.query(`UPDATE organisation_invitations SET status='EXPIRED'
      WHERE organisation_id=$1 AND email=$2 AND status='PENDING'`, [tenant.rows[0].id, parsed.data.email]);
    const invite = await client.query(`INSERT INTO organisation_invitations
      (organisation_id,email,display_name,role_code,token_hash,expires_at,invited_by)
      VALUES($1,$2,$3,$4,$5,$6,$7)
      RETURNING id,email,display_name,role_code,status,expires_at,created_at`,
    [tenant.rows[0].id, parsed.data.email, parsed.data.displayName, roleCode, tokenHash, expiresAt, req.auth.userId]);

    await client.query(`INSERT INTO audit_events
      (organisation_id,actor_user_id,event_type,entity_type,entity_id,reason,metadata)
      VALUES($1,$2,'TENANT_ADMIN_INVITATION_CREATED','ORGANISATION_INVITATION',$3,$4,$5)`,
    [tenant.rows[0].id, req.auth.userId, invite.rows[0].id, parsed.data.reason, { email: parsed.data.email, roleCode }]);
    await client.query('COMMIT');
    return res.status(201).json({
      data: { ...invite.rows[0], invitationToken: token, delivery: 'TOKEN_RETURNED_ONCE_FOR_CONFIGURED_DELIVERY' },
      message: 'One-time invitation created. Deliver the acceptance link through an approved channel.'
    });
  } catch (error: any) {
    await client.query('ROLLBACK');
    if (error?.code === '23505') return fail(res, 'INVITATION_ALREADY_PENDING', 'A pending invitation already exists for this tenant and email', 409);
    throw error;
  } finally {
    client.release();
  }
});

platformRouter.patch('/tenants/:organisationId/admin-invitations/:invitationId/revoke', async (req: any, res) => {
  if (!uuid.safeParse(req.params.organisationId).success || !uuid.safeParse(req.params.invitationId).success) {
    return fail(res, 'INVALID_INVITATION_ID', 'Tenant and invitation IDs must be UUIDs');
  }
  const parsed = z.object({ reason: reasonSchema }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', details: parsed.error.flatten() } });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const invitation = await client.query(`SELECT id,email,role_code,status FROM organisation_invitations
      WHERE id=$1 AND organisation_id=$2 FOR UPDATE`, [req.params.invitationId, req.params.organisationId]);
    if (!invitation.rowCount) {
      await client.query('ROLLBACK');
      return fail(res, 'INVITATION_NOT_FOUND', 'Invitation not found', 404);
    }
    if (invitation.rows[0].status !== 'PENDING') {
      await client.query('ROLLBACK');
      return fail(res, 'INVITATION_NOT_PENDING', 'Only a pending invitation can be revoked', 409);
    }
    await client.query("UPDATE organisation_invitations SET status='REVOKED' WHERE id=$1", [req.params.invitationId]);
    await client.query(`INSERT INTO audit_events
      (organisation_id,actor_user_id,event_type,entity_type,entity_id,reason,metadata)
      VALUES($1,$2,'TENANT_ADMIN_INVITATION_REVOKED','ORGANISATION_INVITATION',$3,$4,$5)`,
    [req.params.organisationId, req.auth.userId, req.params.invitationId, parsed.data.reason,
      { email: invitation.rows[0].email, roleCode: invitation.rows[0].role_code }]);
    await client.query('COMMIT');
    return res.json({ data: { id: req.params.invitationId, status: 'REVOKED' } });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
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
  const parsed=z.object({planCode:z.string().trim().regex(/^[A-Z0-9_-]{2,40}$/),name:z.string().trim().min(2).max(100),description:z.string().max(500).optional(),currency:z.string().regex(/^[A-Za-z]{3}$/).refine((value) => currencyFractionDigits(value) !== null, 'Currency code is invalid').default('INR'),billingInterval:z.enum(['MONTHLY','YEARLY','ONE_TIME']).default('MONTHLY'),amountMinor:z.number().int().min(0).max(1000000000).default(0),limits:planLimitsSchema.default({}),entitlements:planEntitlementsSchema.default({}),reason:reasonSchema}).strict().safeParse(req.body);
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
  const parsed=z.object({name:z.string().trim().min(2).max(100).optional(),description:z.string().max(500).nullable().optional(),amountMinor:z.number().int().min(0).max(1000000000).optional(),limits:planLimitsSchema.optional(),entitlements:planEntitlementsSchema.optional(),active:z.boolean().optional(),reason:reasonSchema}).strict().refine(v=>Object.keys(v).some(k=>k!=='reason')).safeParse(req.body);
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

platformRouter.get('/tenants/:organisationId/subscriptions', async (req, res) => {
  if (!uuid.safeParse(req.params.organisationId).success) return fail(res, 'INVALID_TENANT_ID', 'Tenant ID must be a UUID');
  const tenant = await pool.query("SELECT id FROM organisations WHERE id=$1 AND organisation_type<>'PLATFORM'", [req.params.organisationId]);
  if (!tenant.rowCount) return fail(res, 'TENANT_NOT_FOUND', 'Tenant not found', 404);
  const subscriptions = await pool.query(
    `SELECT s.id,s.plan_id,p.plan_code,p.name plan_name,s.status,s.starts_at,s.ends_at,s.trial_ends_at,
            s.cancelled_at
       FROM tenant_subscriptions s JOIN subscription_plans p ON p.id=s.plan_id
      WHERE s.organisation_id=$1 ORDER BY s.starts_at DESC`,
    [req.params.organisationId]
  );
  return res.json({ data: subscriptions.rows });
});

platformRouter.patch('/tenants/:organisationId/subscriptions/:subscriptionId', async (req: any, res) => {
  if (!uuid.safeParse(req.params.organisationId).success || !uuid.safeParse(req.params.subscriptionId).success) {
    return fail(res, 'INVALID_SUBSCRIPTION_ID', 'Tenant and subscription IDs must be UUIDs');
  }
  const dateTime = z.string().datetime({ offset: true });
  const parsed = z.object({
    status: z.enum(['trial', 'active', 'past_due', 'cancelled', 'expired']).optional(),
    endsAt: dateTime.nullable().optional(),
    trialEndsAt: dateTime.nullable().optional(),
    reason: reasonSchema
  }).strict().refine((value) => Object.keys(value).some((key) => key !== 'reason')).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', details: parsed.error.flatten() } });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const subscription = await client.query(
      `SELECT s.*,p.billing_interval FROM tenant_subscriptions s
         JOIN subscription_plans p ON p.id=s.plan_id
        WHERE s.id=$1 AND s.organisation_id=$2 FOR UPDATE`,
      [req.params.subscriptionId, req.params.organisationId]
    );
    if (!subscription.rowCount) {
      await client.query('ROLLBACK');
      return fail(res, 'SUBSCRIPTION_NOT_FOUND', 'Tenant subscription not found', 404);
    }
    const current = subscription.rows[0];
    const targetStatus = parsed.data.status ?? current.status;
    if (parsed.data.endsAt && new Date(parsed.data.endsAt).getTime() <= new Date(current.starts_at).getTime()) {
      await client.query('ROLLBACK');
      return fail(res, 'INVALID_SUBSCRIPTION_END', 'Subscription end date must be after its start date');
    }
    if (parsed.data.trialEndsAt && new Date(parsed.data.trialEndsAt).getTime() <= new Date(current.starts_at).getTime()) {
      await client.query('ROLLBACK');
      return fail(res, 'INVALID_TRIAL_END', 'Trial end date must be after its start date');
    }
    if (targetStatus === 'cancelled' && current.status === 'cancelled'
      && !Object.hasOwn(parsed.data, 'endsAt') && !Object.hasOwn(parsed.data, 'trialEndsAt')) {
      await client.query('ROLLBACK');
      return fail(res, 'SUBSCRIPTION_ALREADY_CANCELLED', 'Subscription is already cancelled', 409);
    }

    const updated = await client.query(
      `UPDATE tenant_subscriptions
          SET status=$1,
              ends_at=CASE WHEN $2::boolean THEN $3 ELSE ends_at END,
              trial_ends_at=CASE WHEN $4::boolean THEN $5 ELSE trial_ends_at END,
              cancelled_at=CASE WHEN $1='cancelled' THEN COALESCE(cancelled_at,NOW()) ELSE NULL END,
              updated_at=NOW()
        WHERE id=$6 AND organisation_id=$7
        RETURNING id,plan_id,status,starts_at,ends_at,trial_ends_at,cancelled_at,updated_at`,
      [targetStatus, Object.hasOwn(parsed.data, 'endsAt'), parsed.data.endsAt ?? null,
        Object.hasOwn(parsed.data, 'trialEndsAt'), parsed.data.trialEndsAt ?? null,
        req.params.subscriptionId, req.params.organisationId]
    );
    await client.query(
      `INSERT INTO platform_tenant_lifecycle_events(organisation_id,actor_user_id,event_type,reason,before_state,after_state)
       VALUES($1,$2,'SUBSCRIPTION_CHANGED',$3,$4,$5)`,
      [req.params.organisationId, req.auth.userId, parsed.data.reason,
        { status: current.status, endsAt: current.ends_at, trialEndsAt: current.trial_ends_at },
        { status: targetStatus, endsAt: updated.rows[0].ends_at, trialEndsAt: updated.rows[0].trial_ends_at }]
    );
    await client.query(
      `INSERT INTO audit_events(organisation_id,actor_user_id,event_type,entity_type,entity_id,reason,metadata)
       VALUES($1,$2,'SUBSCRIPTION_CHANGED','SUBSCRIPTION',$3,$4,$5)`,
      [req.params.organisationId, req.auth.userId, req.params.subscriptionId, parsed.data.reason,
        { previousStatus: current.status, status: targetStatus, endsAt: updated.rows[0].ends_at,
          trialEndsAt: updated.rows[0].trial_ends_at, billingInterval: current.billing_interval }]
    );
    await client.query('COMMIT');
    return res.json({ data: updated.rows[0], message: 'Subscription updated. No payment was collected.' });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
});

platformRouter.get('/tenants/:organisationId/invoices', async (req, res) => {
  if (!uuid.safeParse(req.params.organisationId).success) return fail(res, 'INVALID_TENANT_ID', 'Tenant ID must be a UUID');
  const tenant = await pool.query("SELECT id FROM organisations WHERE id=$1 AND organisation_type<>'PLATFORM'", [req.params.organisationId]);
  if (!tenant.rowCount) return fail(res, 'TENANT_NOT_FOUND', 'Tenant not found', 404);
  const invoices = await pool.query(
    `SELECT i.id,i.invoice_no,i.amount,i.amount_minor,i.currency,i.status,i.issued_at,i.due_at,
            i.description,i.subscription_id,p.plan_code,p.name plan_name,i.created_by,i.updated_at,
            COALESCE((SELECT SUM(e.amount_minor) FROM platform_manual_payment_evidence e
                       WHERE e.invoice_id=i.id AND e.status='ACCEPTED'),0)::bigint accepted_amount_minor
       FROM saas_billing_invoices i
       LEFT JOIN tenant_subscriptions s ON s.id=i.subscription_id
       LEFT JOIN subscription_plans p ON p.id=COALESCE(i.plan_id,s.plan_id)
      WHERE i.organisation_id=$1 ORDER BY COALESCE(i.issued_at,i.updated_at) DESC`,
    [req.params.organisationId]
  );
  return res.json({ data: invoices.rows });
});

platformRouter.post('/tenants/:organisationId/invoices', async (req: any, res) => {
  if (!uuid.safeParse(req.params.organisationId).success) return fail(res, 'INVALID_TENANT_ID', 'Tenant ID must be a UUID');
  const parsed = z.object({
    subscriptionId: uuid,
    amountMinor: z.number().int().positive().max(1000000000),
    currency: z.string().regex(/^[A-Za-z]{3}$/).refine((value) => currencyFractionDigits(value) !== null, 'Currency code is invalid').optional(),
    dueAt: z.string().datetime({ offset: true }).optional(),
    description: z.string().trim().min(2).max(500),
    reason: reasonSchema
  }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', details: parsed.error.flatten() } });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const subscription = await client.query(
      `SELECT s.id,s.plan_id,p.currency FROM tenant_subscriptions s
         JOIN subscription_plans p ON p.id=s.plan_id
        WHERE s.id=$1 AND s.organisation_id=$2 FOR UPDATE`,
      [parsed.data.subscriptionId, req.params.organisationId]
    );
    if (!subscription.rowCount) {
      await client.query('ROLLBACK');
      return fail(res, 'SUBSCRIPTION_NOT_FOUND', 'Tenant subscription not found', 404);
    }
    const invoiceNo = `ACP-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${randomBytes(3).toString('hex').toUpperCase()}`;
    const currency = parsed.data.currency?.toUpperCase() ?? subscription.rows[0].currency.trim();
    const fractionDigits = currencyFractionDigits(currency);
    if (fractionDigits === null) {
      await client.query('ROLLBACK');
      return fail(res, 'INVALID_CURRENCY', 'Invoice currency is not a valid currency code');
    }
    const invoice = await client.query(
      `INSERT INTO saas_billing_invoices
         (organisation_id,invoice_no,amount,amount_minor,currency,status,subscription_id,plan_id,description,due_at,created_by)
       VALUES($1,$2,$3,$4,$5,'draft',$6,$7,$8,$9,$10)
       RETURNING id,organisation_id,invoice_no,amount,amount_minor,currency,status,subscription_id,plan_id,description,due_at,created_by,updated_at`,
      [req.params.organisationId, invoiceNo, parsed.data.amountMinor / (10 ** fractionDigits), parsed.data.amountMinor,
        currency, parsed.data.subscriptionId, subscription.rows[0].plan_id, parsed.data.description,
        parsed.data.dueAt ?? null, req.auth.userId]
    );
    await client.query(
      `INSERT INTO audit_events(organisation_id,actor_user_id,event_type,entity_type,entity_id,reason,metadata)
       VALUES($1,$2,'SAAS_INVOICE_CREATED','SAAS_BILLING_INVOICE',$3,$4,$5)`,
      [req.params.organisationId, req.auth.userId, invoice.rows[0].id, parsed.data.reason,
        { invoiceNo, amountMinor: parsed.data.amountMinor, currency, status: 'draft' }]
    );
    await client.query('COMMIT');
    return res.status(201).json({ data: invoice.rows[0], message: 'Draft invoice recorded. No payment was initiated.' });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
});

platformRouter.patch('/tenants/:organisationId/invoices/:invoiceId', async (req: any, res) => {
  if (!uuid.safeParse(req.params.organisationId).success || !uuid.safeParse(req.params.invoiceId).success) {
    return fail(res, 'INVALID_INVOICE_ID', 'Tenant and invoice IDs must be UUIDs');
  }
  const parsed = z.object({
    status: z.enum(['ISSUED', 'VOID']),
    reason: reasonSchema
  }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', details: parsed.error.flatten() } });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const invoice = await client.query(
      'SELECT id,status FROM saas_billing_invoices WHERE id=$1 AND organisation_id=$2 FOR UPDATE',
      [req.params.invoiceId, req.params.organisationId]
    );
    if (!invoice.rowCount) {
      await client.query('ROLLBACK');
      return fail(res, 'INVOICE_NOT_FOUND', 'Invoice not found', 404);
    }
    if (invoice.rows[0].status !== 'draft') {
      await client.query('ROLLBACK');
      return fail(res, 'INVALID_INVOICE_TRANSITION', 'Only a draft invoice can be issued or voided', 409);
    }
    const status = parsed.data.status.toLowerCase();
    const updated = await client.query(
      `UPDATE saas_billing_invoices SET status=$1,issued_at=CASE WHEN $1='issued' THEN NOW() ELSE issued_at END,
              updated_at=NOW() WHERE id=$2 RETURNING id,invoice_no,status,issued_at,updated_at`,
      [status, req.params.invoiceId]
    );
    await client.query(
      `INSERT INTO audit_events(organisation_id,actor_user_id,event_type,entity_type,entity_id,reason,metadata)
       VALUES($1,$2,'SAAS_INVOICE_STATUS_CHANGED','SAAS_BILLING_INVOICE',$3,$4,$5)`,
      [req.params.organisationId, req.auth.userId, req.params.invoiceId, parsed.data.reason,
        { previousStatus: invoice.rows[0].status, status }]
    );
    await client.query('COMMIT');
    return res.json({ data: updated.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
});

platformRouter.post('/tenants/:organisationId/invoices/:invoiceId/payment-evidence', async (req: any, res) => {
  if (!uuid.safeParse(req.params.organisationId).success || !uuid.safeParse(req.params.invoiceId).success) {
    return fail(res, 'INVALID_INVOICE_ID', 'Tenant and invoice IDs must be UUIDs');
  }
  const parsed = z.object({
    amountMinor: z.number().int().positive().max(1000000000),
    externalReference: z.string().trim().min(2).max(120),
    evidenceNote: z.string().trim().min(10).max(2000),
    reason: reasonSchema
  }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', details: parsed.error.flatten() } });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const invoice = await client.query(
      `SELECT id,currency,status,amount_minor FROM saas_billing_invoices
        WHERE id=$1 AND organisation_id=$2 FOR UPDATE`,
      [req.params.invoiceId, req.params.organisationId]
    );
    if (!invoice.rowCount) {
      await client.query('ROLLBACK');
      return fail(res, 'INVOICE_NOT_FOUND', 'Invoice not found', 404);
    }
    if (invoice.rows[0].status !== 'issued' || invoice.rows[0].amount_minor === null) {
      await client.query('ROLLBACK');
      return fail(res, 'INVOICE_NOT_PAYABLE', 'Only an issued invoice with a recorded amount can have payment evidence', 409);
    }
    const recordedEvidence = await client.query(
      `SELECT COALESCE(SUM(amount_minor),0)::bigint total_minor
         FROM platform_manual_payment_evidence
        WHERE invoice_id=$1 AND status IN ('PENDING_REVIEW','ACCEPTED')`,
      [req.params.invoiceId]
    );
    if (Number(recordedEvidence.rows[0].total_minor) + parsed.data.amountMinor > Number(invoice.rows[0].amount_minor)) {
      await client.query('ROLLBACK');
      return fail(res, 'EVIDENCE_EXCEEDS_INVOICE', 'Submitted evidence cannot exceed the remaining invoice amount', 409);
    }
    const evidence = await client.query(
      `INSERT INTO platform_manual_payment_evidence
         (organisation_id,invoice_id,amount_minor,currency,external_reference,evidence_note,recorded_by)
       VALUES($1,$2,$3,$4,$5,$6,$7)
       RETURNING id,invoice_id,amount_minor,currency,external_reference,evidence_note,status,recorded_by,created_at`,
      [req.params.organisationId, req.params.invoiceId, parsed.data.amountMinor, invoice.rows[0].currency,
        parsed.data.externalReference, parsed.data.evidenceNote, req.auth.userId]
    );
    await client.query(
      `INSERT INTO audit_events(organisation_id,actor_user_id,event_type,entity_type,entity_id,reason,metadata)
       VALUES($1,$2,'MANUAL_PAYMENT_EVIDENCE_RECORDED','MANUAL_PAYMENT_EVIDENCE',$3,$4,$5)`,
      [req.params.organisationId, req.auth.userId, evidence.rows[0].id, parsed.data.reason,
        { invoiceId: req.params.invoiceId, amountMinor: parsed.data.amountMinor, currency: invoice.rows[0].currency }]
    );
    await client.query('COMMIT');
    return res.status(201).json({
      data: evidence.rows[0],
      message: 'Evidence of an externally completed transfer recorded for review. The application did not initiate a payment.'
    });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
});

platformRouter.get('/payment-evidence', async (req, res) => {
  const parsed = z.object({ status: z.enum(['PENDING_REVIEW', 'ACCEPTED', 'REJECTED']).optional() }).safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', details: parsed.error.flatten() } });
  const evidence = await pool.query(
    `SELECT e.id,e.organisation_id,o.display_name organisation_name,e.invoice_id,i.invoice_no,
            e.amount_minor,e.currency,e.external_reference,e.evidence_note,e.status,
            e.recorded_by,e.reviewed_by,e.review_reason,e.created_at,e.reviewed_at
       FROM platform_manual_payment_evidence e
       JOIN organisations o ON o.id=e.organisation_id
       JOIN saas_billing_invoices i ON i.id=e.invoice_id
      WHERE ($1::text IS NULL OR e.status=$1)
      ORDER BY e.created_at DESC LIMIT 200`,
    [parsed.data.status ?? null]
  );
  return res.json({ data: evidence.rows });
});

platformRouter.patch('/payment-evidence/:evidenceId/review', async (req: any, res) => {
  if (!uuid.safeParse(req.params.evidenceId).success) return fail(res, 'INVALID_EVIDENCE_ID', 'Evidence ID must be a UUID');
  const parsed = z.object({
    decision: z.enum(['ACCEPTED', 'REJECTED']),
    reason: reasonSchema
  }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', details: parsed.error.flatten() } });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const evidence = await client.query(
      `SELECT e.*,i.amount_minor invoice_amount_minor,i.status invoice_status
         FROM platform_manual_payment_evidence e
         JOIN saas_billing_invoices i ON i.id=e.invoice_id
        WHERE e.id=$1 FOR UPDATE OF e,i`,
      [req.params.evidenceId]
    );
    if (!evidence.rowCount) {
      await client.query('ROLLBACK');
      return fail(res, 'EVIDENCE_NOT_FOUND', 'Payment evidence not found', 404);
    }
    if (evidence.rows[0].status !== 'PENDING_REVIEW') {
      await client.query('ROLLBACK');
      return fail(res, 'EVIDENCE_ALREADY_REVIEWED', 'Only pending evidence can be reviewed', 409);
    }
    if (parsed.data.decision === 'ACCEPTED') {
      if (evidence.rows[0].invoice_status !== 'issued') {
        await client.query('ROLLBACK');
        return fail(res, 'INVOICE_NOT_PAYABLE', 'Evidence cannot be accepted for an invoice that is no longer issued', 409);
      }
      const previous = await client.query(
        `SELECT COALESCE(SUM(amount_minor),0)::bigint accepted_minor
           FROM platform_manual_payment_evidence
          WHERE invoice_id=$1 AND status='ACCEPTED'`,
        [evidence.rows[0].invoice_id]
      );
      if (Number(previous.rows[0].accepted_minor) + Number(evidence.rows[0].amount_minor) > Number(evidence.rows[0].invoice_amount_minor)) {
        await client.query('ROLLBACK');
        return fail(res, 'EVIDENCE_EXCEEDS_INVOICE', 'Accepted evidence cannot exceed the invoice amount', 409);
      }
    }
    const reviewed = await client.query(
      `UPDATE platform_manual_payment_evidence SET status=$1,reviewed_by=$2,review_reason=$3,reviewed_at=NOW()
        WHERE id=$4 RETURNING id,organisation_id,invoice_id,status,amount_minor,currency,reviewed_by,review_reason,reviewed_at`,
      [parsed.data.decision, req.auth.userId, parsed.data.reason, req.params.evidenceId]
    );
    if (parsed.data.decision === 'ACCEPTED') {
      const total = await client.query(
        `SELECT COALESCE(SUM(amount_minor),0)::bigint accepted_minor
           FROM platform_manual_payment_evidence
          WHERE invoice_id=$1 AND status='ACCEPTED'`,
        [evidence.rows[0].invoice_id]
      );
      if (Number(total.rows[0].accepted_minor) === Number(evidence.rows[0].invoice_amount_minor)) {
        await client.query("UPDATE saas_billing_invoices SET status='paid',updated_at=NOW() WHERE id=$1",
          [evidence.rows[0].invoice_id]);
      }
    }
    await client.query(
      `INSERT INTO audit_events(organisation_id,actor_user_id,event_type,entity_type,entity_id,reason,metadata)
       VALUES($1,$2,'MANUAL_PAYMENT_EVIDENCE_REVIEWED','MANUAL_PAYMENT_EVIDENCE',$3,$4,$5)`,
      [evidence.rows[0].organisation_id, req.auth.userId, req.params.evidenceId, parsed.data.reason,
        { decision: parsed.data.decision, invoiceId: evidence.rows[0].invoice_id }]
    );
    await client.query('COMMIT');
    return res.json({
      data: reviewed.rows[0],
      message: parsed.data.decision === 'ACCEPTED'
        ? 'Evidence accepted as an externally completed transfer. No payment was initiated by the application.'
        : 'Payment evidence rejected.'
    });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
});

platformRouter.get('/support-cases', async (req, res) => {
  const parsed = z.object({
    status: z.enum(['OPEN', 'IN_PROGRESS', 'WAITING_ON_TENANT', 'RESOLVED', 'CLOSED']).optional()
  }).safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', details: parsed.error.flatten() } });
  const cases = await pool.query(
    `SELECT c.id,c.organisation_id,o.display_name organisation_name,c.case_number,c.subject,c.description,
            c.priority,c.status,c.resolution,c.created_by,c.created_at,c.updated_at,c.resolved_at,
            (SELECT COUNT(*)::int FROM platform_support_case_notes n WHERE n.case_id=c.id) note_count
       FROM platform_support_cases c JOIN organisations o ON o.id=c.organisation_id
      WHERE ($1::text IS NULL OR c.status=$1)
      ORDER BY c.updated_at DESC LIMIT 200`,
    [parsed.data.status ?? null]
  );
  return res.json({ data: cases.rows });
});

platformRouter.post('/support-cases', async (req: any, res) => {
  const parsed = z.object({
    organisationId: uuid,
    subject: z.string().trim().min(4).max(160),
    description: z.string().trim().min(10).max(4000),
    priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).default('NORMAL'),
    reason: reasonSchema
  }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', details: parsed.error.flatten() } });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const tenant = await client.query("SELECT id FROM organisations WHERE id=$1 AND organisation_type<>'PLATFORM' FOR UPDATE",
      [parsed.data.organisationId]);
    if (!tenant.rowCount) {
      await client.query('ROLLBACK');
      return fail(res, 'TENANT_NOT_FOUND', 'Tenant not found', 404);
    }
    const caseNumber = `SUP-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${randomBytes(3).toString('hex').toUpperCase()}`;
    const created = await client.query(
      `INSERT INTO platform_support_cases(organisation_id,case_number,subject,description,priority,created_by)
       VALUES($1,$2,$3,$4,$5,$6)
       RETURNING id,organisation_id,case_number,subject,description,priority,status,created_by,created_at,updated_at`,
      [parsed.data.organisationId, caseNumber, parsed.data.subject, parsed.data.description, parsed.data.priority, req.auth.userId]
    );
    await client.query(
      `INSERT INTO audit_events(organisation_id,actor_user_id,event_type,entity_type,entity_id,reason,metadata)
       VALUES($1,$2,'PLATFORM_SUPPORT_CASE_CREATED','PLATFORM_SUPPORT_CASE',$3,$4,$5)`,
      [parsed.data.organisationId, req.auth.userId, created.rows[0].id, parsed.data.reason,
        { caseNumber, priority: parsed.data.priority }]
    );
    await client.query('COMMIT');
    return res.status(201).json({ data: created.rows[0], message: 'Internal support case created; no tenant impersonation or external delivery was performed.' });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
});

platformRouter.patch('/support-cases/:caseId', async (req: any, res) => {
  if (!uuid.safeParse(req.params.caseId).success) return fail(res, 'INVALID_CASE_ID', 'Support case ID must be a UUID');
  const parsed = z.object({
    status: z.enum(['OPEN', 'IN_PROGRESS', 'WAITING_ON_TENANT', 'RESOLVED', 'CLOSED']),
    resolution: z.string().trim().min(8).max(2000).optional(),
    reason: reasonSchema
  }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', details: parsed.error.flatten() } });
  if (['RESOLVED', 'CLOSED'].includes(parsed.data.status) && !parsed.data.resolution) {
    return fail(res, 'RESOLUTION_REQUIRED', 'Provide a resolution note when resolving or closing a case');
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query('SELECT * FROM platform_support_cases WHERE id=$1 FOR UPDATE', [req.params.caseId]);
    if (!current.rowCount) {
      await client.query('ROLLBACK');
      return fail(res, 'SUPPORT_CASE_NOT_FOUND', 'Support case not found', 404);
    }
    const updated = await client.query(
      `UPDATE platform_support_cases SET status=$1,
              resolution=CASE WHEN $1 IN ('RESOLVED','CLOSED') THEN COALESCE($2,resolution) ELSE NULL END,
              resolved_at=CASE WHEN $1 IN ('RESOLVED','CLOSED') THEN COALESCE(resolved_at,NOW()) ELSE NULL END,
              updated_at=NOW() WHERE id=$3
       RETURNING id,organisation_id,case_number,status,resolution,updated_at,resolved_at`,
      [parsed.data.status, parsed.data.resolution ?? null, req.params.caseId]
    );
    await client.query(
      `INSERT INTO audit_events(organisation_id,actor_user_id,event_type,entity_type,entity_id,reason,metadata)
       VALUES($1,$2,'PLATFORM_SUPPORT_CASE_UPDATED','PLATFORM_SUPPORT_CASE',$3,$4,$5)`,
      [current.rows[0].organisation_id, req.auth.userId, req.params.caseId, parsed.data.reason,
        { previousStatus: current.rows[0].status, status: parsed.data.status }]
    );
    await client.query('COMMIT');
    return res.json({ data: updated.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
});

platformRouter.get('/support-cases/:caseId/notes', async (req, res) => {
  if (!uuid.safeParse(req.params.caseId).success) return fail(res, 'INVALID_CASE_ID', 'Support case ID must be a UUID');
  const supportCase = await pool.query('SELECT id FROM platform_support_cases WHERE id=$1', [req.params.caseId]);
  if (!supportCase.rowCount) return fail(res, 'SUPPORT_CASE_NOT_FOUND', 'Support case not found', 404);
  const notes = await pool.query(
    `SELECT n.id,n.case_id,n.actor_user_id,u.display_name actor_name,n.note,n.created_at
       FROM platform_support_case_notes n JOIN users u ON u.id=n.actor_user_id
      WHERE n.case_id=$1 ORDER BY n.created_at`,
    [req.params.caseId]
  );
  return res.json({ data: notes.rows });
});

platformRouter.post('/support-cases/:caseId/notes', async (req: any, res) => {
  if (!uuid.safeParse(req.params.caseId).success) return fail(res, 'INVALID_CASE_ID', 'Support case ID must be a UUID');
  const parsed = z.object({ note: z.string().trim().min(4).max(2000), reason: reasonSchema }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', details: parsed.error.flatten() } });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const supportCase = await client.query('SELECT id,organisation_id FROM platform_support_cases WHERE id=$1 FOR UPDATE',
      [req.params.caseId]);
    if (!supportCase.rowCount) {
      await client.query('ROLLBACK');
      return fail(res, 'SUPPORT_CASE_NOT_FOUND', 'Support case not found', 404);
    }
    const note = await client.query(
      `INSERT INTO platform_support_case_notes(case_id,actor_user_id,note)
       VALUES($1,$2,$3) RETURNING id,case_id,actor_user_id,note,created_at`,
      [req.params.caseId, req.auth.userId, parsed.data.note]
    );
    await client.query('UPDATE platform_support_cases SET updated_at=NOW() WHERE id=$1', [req.params.caseId]);
    await client.query(
      `INSERT INTO audit_events(organisation_id,actor_user_id,event_type,entity_type,entity_id,reason,metadata)
       VALUES($1,$2,'PLATFORM_SUPPORT_NOTE_ADDED','PLATFORM_SUPPORT_CASE',$3,$4,$5)`,
      [supportCase.rows[0].organisation_id, req.auth.userId, req.params.caseId, parsed.data.reason,
        { noteId: note.rows[0].id }]
    );
    await client.query('COMMIT');
    return res.status(201).json({ data: note.rows[0], visibility: 'PLATFORM_INTERNAL_ONLY' });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
});
