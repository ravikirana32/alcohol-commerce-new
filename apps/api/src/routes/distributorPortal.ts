import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { authenticate } from '../middleware/authenticate.js';
import { requirePermission } from '../middleware/requirePermission.js';
import { requireOrgScope } from '../middleware/requireOrgScope.js';
import { requireEntitlement } from '../middleware/requireEntitlement.js';

export const distributorPortalRouter = Router();
distributorPortalRouter.use(authenticate, requireOrgScope, requireEntitlement('distributor_portal'));
const uuid = z.string().uuid();
const org = (req: any) => req.auth.organisationId as string;
const fail = (res: any, code: string, message: string, status = 400) => res.status(status).json({ error: { code, message } });

async function requireDistributor(organisationId: string) {
  return pool.query("SELECT id FROM organisations WHERE id=$1 AND organisation_type='DISTRIBUTOR' AND status='ACTIVE'", [organisationId]);
}

distributorPortalRouter.get('/platform/distributor-portal', requirePermission('distributor:review'), async (req: any, res: any) => {
  if (!req.auth?.isPlatformAdmin) return fail(res, 'PLATFORM_ADMIN_REQUIRED', 'Platform administrator required', 403);
  const result = await pool.query(`SELECT o.id organisation_id,o.display_name,o.legal_name,o.status organisation_status,
      p.id profile_id,p.public_name,p.gstin,p.contact_email,p.contact_phone,p.territory,p.contact,p.verification_status,p.updated_at,
      COALESCE((SELECT COUNT(*)::int FROM distributor_outlet_assignments a
        WHERE a.distributor_org_id=o.id AND a.status='ACTIVE'),0) active_assignments
    FROM organisations o LEFT JOIN distributor_profiles p ON p.organisation_id=o.id
    WHERE o.organisation_type='DISTRIBUTOR' ORDER BY o.display_name`);
  res.json({ data: result.rows });
});

distributorPortalRouter.get('/platform/distributor-portal/outlets', requirePermission('distributor:review'), async (req: any, res: any) => {
  if (!req.auth?.isPlatformAdmin) return fail(res, 'PLATFORM_ADMIN_REQUIRED', 'Platform administrator required', 403);
  const query = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
  const result = await pool.query(`SELECT o.id outlet_id,o.outlet_code,o.name outlet_name,o.state_code,o.district,
      buyer.id buyer_organisation_id,buyer.display_name buyer_name,buyer.organisation_type buyer_type
    FROM outlets o JOIN organisations buyer ON buyer.id=o.organisation_id
    WHERE o.status='ACTIVE' AND buyer.status='ACTIVE'
      AND buyer.organisation_type IN ('RETAILER','BAR_OPERATOR')
      AND ($1::text='' OR o.name ILIKE '%'||$1||'%' OR o.outlet_code ILIKE '%'||$1||'%'
        OR buyer.display_name ILIKE '%'||$1||'%')
    ORDER BY buyer.display_name,o.name`, [query]);
  res.json({ data: result.rows });
});

distributorPortalRouter.get('/platform/distributor-portal/:organisationId/assignments', requirePermission('distributor:review'), async (req: any, res: any) => {
  if (!req.auth?.isPlatformAdmin) return fail(res, 'PLATFORM_ADMIN_REQUIRED', 'Platform administrator required', 403);
  if (!uuid.safeParse(req.params.organisationId).success) return fail(res, 'INVALID_ORGANISATION_ID', 'Invalid organisation id');
  const distributor = await pool.query("SELECT id FROM organisations WHERE id=$1 AND organisation_type='DISTRIBUTOR'", [req.params.organisationId]);
  if (!distributor.rowCount) return fail(res, 'DISTRIBUTOR_NOT_FOUND', 'Distributor organisation not found', 404);
  const result = await pool.query(`SELECT a.id assignment_id,a.distributor_org_id,a.outlet_id,a.territory_code,
      a.assignment_note,a.status assignment_status,a.assigned_by,a.created_at,a.updated_at,
      o.outlet_code,o.name outlet_name,o.status outlet_status,bo.display_name buyer_name,bo.organisation_type buyer_type
    FROM distributor_outlet_assignments a
    JOIN outlets o ON o.id=a.outlet_id
    JOIN organisations bo ON bo.id=o.organisation_id
    WHERE a.distributor_org_id=$1 ORDER BY a.status,o.name`, [req.params.organisationId]);
  res.json({ data: result.rows });
});

// A distributor can edit its own profile; every material edit returns verification to PENDING.
distributorPortalRouter.get('/distributor-portal/profile', requirePermission('distributor:read'), async (req: any, res: any) => {
  const valid = await requireDistributor(org(req));
  if (!valid.rowCount) return fail(res, 'DISTRIBUTOR_ORGANISATION_REQUIRED', 'Active distributor organisation required', 403);
  const result = await pool.query('SELECT * FROM distributor_profiles WHERE organisation_id=$1', [org(req)]);
  res.json({ data: result.rows[0] ?? null });
});

distributorPortalRouter.put('/distributor-portal/profile', requirePermission('distributor:manage'), async (req: any, res: any) => {
  const parsed = z.object({
    publicName: z.string().trim().min(2).max(160),
    gstin: z.string().trim().max(15).optional(),
    contactEmail: z.string().email().optional(),
    contactPhone: z.string().trim().max(30).optional(),
    territory: z.record(z.string(), z.unknown()).default({}),
    contact: z.record(z.string(), z.unknown()).default({})
  }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const valid = await requireDistributor(org(req));
  if (!valid.rowCount) return fail(res, 'DISTRIBUTOR_ORGANISATION_REQUIRED', 'Active distributor organisation required', 403);
  const d = parsed.data, c = await pool.connect();
  try {
    await c.query('BEGIN');
    const saved = await c.query(`INSERT INTO distributor_profiles
      (organisation_id,public_name,gstin,contact_email,contact_phone,territory,contact,verification_status)
      VALUES($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,'PENDING')
      ON CONFLICT(organisation_id) DO UPDATE SET public_name=EXCLUDED.public_name,gstin=EXCLUDED.gstin,
      contact_email=EXCLUDED.contact_email,contact_phone=EXCLUDED.contact_phone,territory=EXCLUDED.territory,
      contact=EXCLUDED.contact,verification_status='PENDING',updated_at=NOW() RETURNING *`,
      [org(req),d.publicName,d.gstin??null,d.contactEmail??null,d.contactPhone??null,JSON.stringify(d.territory),JSON.stringify(d.contact)]);
    await c.query(`INSERT INTO distributor_portal_audit_events
      (organisation_id,actor_user_id,event_type,entity_type,entity_id,metadata)
      VALUES($1,$2,'PROFILE_SAVED','DISTRIBUTOR_PROFILE',$3,$4::jsonb)`,
      [org(req),req.auth.userId,saved.rows[0].id,JSON.stringify({ verificationStatus: 'PENDING' })]);
    await c.query('COMMIT');
    res.status(200).json({ data: saved.rows[0] });
  } catch (error) { await c.query('ROLLBACK'); throw error; } finally { c.release(); }
});

// Platform review is separate from distributor self-service and requires an auditable reference.
distributorPortalRouter.post('/platform/distributor-portal/:organisationId/review', requirePermission('distributor:review'), async (req: any, res: any) => {
  if (!req.auth?.isPlatformAdmin) return fail(res, 'PLATFORM_ADMIN_REQUIRED', 'Platform administrator required', 403);
  if (!uuid.safeParse(req.params.organisationId).success) return fail(res, 'INVALID_ORGANISATION_ID', 'Invalid organisation id');
  const parsed = z.object({ decision: z.enum(['VERIFIED','REJECTED']), reviewReference: z.string().trim().min(4).max(120), reviewNote: z.string().trim().min(3).max(2000) }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const target = await pool.query("SELECT id FROM organisations WHERE id=$1 AND organisation_type='DISTRIBUTOR'", [req.params.organisationId]);
  if (!target.rowCount) return fail(res, 'DISTRIBUTOR_NOT_FOUND', 'Distributor organisation not found', 404);
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const profile = await c.query('SELECT id,verification_status FROM distributor_profiles WHERE organisation_id=$1 FOR UPDATE', [req.params.organisationId]);
    if (!profile.rowCount) { await c.query('ROLLBACK'); return fail(res, 'DISTRIBUTOR_PROFILE_NOT_FOUND', 'Distributor profile must be submitted before review', 404); }
    if (profile.rows[0].verification_status !== 'PENDING') {
      await c.query('ROLLBACK');
      return fail(res, 'PROFILE_NOT_PENDING', 'Only pending distributor profiles can be reviewed', 409);
    }
    const review = await c.query(`INSERT INTO distributor_profile_reviews
      (organisation_id,decision,review_reference,review_note,reviewer_user_id)
      VALUES($1,$2,$3,$4,$5) RETURNING *`,
      [req.params.organisationId,parsed.data.decision,parsed.data.reviewReference,parsed.data.reviewNote,req.auth.userId]);
    await c.query('UPDATE distributor_profiles SET verification_status=$1,updated_at=NOW() WHERE organisation_id=$2', [parsed.data.decision,req.params.organisationId]);
    await c.query(`INSERT INTO distributor_portal_audit_events
      (organisation_id,actor_user_id,event_type,entity_type,entity_id,metadata)
      VALUES($1,$2,'PROFILE_REVIEWED','DISTRIBUTOR_PROFILE',$3,$4::jsonb)`,
      [req.params.organisationId,req.auth.userId,profile.rows[0].id,JSON.stringify(parsed.data)]);
    await c.query('COMMIT');
    res.json({ data: review.rows[0] });
  } catch (error) { await c.query('ROLLBACK'); throw error; } finally { c.release(); }
});

distributorPortalRouter.post('/platform/distributor-portal/:organisationId/assignments/:assignmentId/revoke', requirePermission('distributor:manage'), async (req: any, res: any) => {
  if (!req.auth?.isPlatformAdmin) return fail(res, 'PLATFORM_ADMIN_REQUIRED', 'Platform administrator required', 403);
  if (!uuid.safeParse(req.params.organisationId).success || !uuid.safeParse(req.params.assignmentId).success) {
    return fail(res, 'INVALID_ASSIGNMENT_ID', 'Distributor and assignment ids must be UUIDs');
  }
  const parsed = z.object({ reason: z.string().trim().min(3).max(500) }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const assignment = await c.query(`SELECT a.id,a.outlet_id,a.status
      FROM distributor_outlet_assignments a
      JOIN organisations d ON d.id=a.distributor_org_id AND d.organisation_type='DISTRIBUTOR'
      WHERE a.id=$1 AND a.distributor_org_id=$2 FOR UPDATE OF a`, [req.params.assignmentId,req.params.organisationId]);
    if (!assignment.rowCount) { await c.query('ROLLBACK'); return fail(res, 'ASSIGNMENT_NOT_FOUND', 'Distributor outlet assignment not found', 404); }
    if (assignment.rows[0].status !== 'ACTIVE') { await c.query('ROLLBACK'); return fail(res, 'ASSIGNMENT_NOT_ACTIVE', 'Only active assignments can be revoked', 409); }
    const updated = await c.query(`UPDATE distributor_outlet_assignments
      SET status='REVOKED',assignment_note=$1,updated_at=NOW() WHERE id=$2 RETURNING *`,
      [parsed.data.reason,req.params.assignmentId]);
    await c.query(`INSERT INTO distributor_portal_audit_events
      (organisation_id,actor_user_id,event_type,entity_type,entity_id,metadata)
      VALUES($1,$2,'OUTLET_ASSIGNMENT_REVOKED','DISTRIBUTOR_OUTLET_ASSIGNMENT',$3,$4::jsonb)`,
      [req.params.organisationId,req.auth.userId,req.params.assignmentId,JSON.stringify({ outletId: assignment.rows[0].outlet_id, reason: parsed.data.reason })]);
    await c.query('COMMIT');
    res.json({ data: updated.rows[0] });
  } catch (error) { await c.query('ROLLBACK'); throw error; } finally { c.release(); }
});

distributorPortalRouter.get('/distributor-portal/outlets', requirePermission('distributor:read'), async (req: any, res: any) => {
  const valid = await requireDistributor(org(req));
  if (!valid.rowCount) return fail(res, 'DISTRIBUTOR_ORGANISATION_REQUIRED', 'Active distributor organisation required', 403);
  const result = await pool.query(`SELECT a.id assignment_id,a.territory_code,a.status assignment_status,a.assignment_note,
    o.id outlet_id,o.name outlet_name,o.organisation_id buyer_organisation_id,bo.display_name buyer_name
    FROM distributor_outlet_assignments a JOIN outlets o ON o.id=a.outlet_id
    LEFT JOIN organisations bo ON bo.id=o.organisation_id
    WHERE a.distributor_org_id=$1 ORDER BY a.status,o.name`, [org(req)]);
  res.json({ data: result.rows });
});

distributorPortalRouter.get('/distributor-portal/dashboard', requirePermission('distributor:read'), async (req: any, res: any) => {
  const valid = await requireDistributor(org(req));
  if (!valid.rowCount) return fail(res, 'DISTRIBUTOR_ORGANISATION_REQUIRED', 'Active distributor organisation required', 403);
  const [profile, assignments, relationships, orders] = await Promise.all([
    pool.query('SELECT verification_status FROM distributor_profiles WHERE organisation_id=$1', [org(req)]),
    pool.query("SELECT count(*)::int total,count(*) FILTER (WHERE status='ACTIVE')::int active FROM distributor_outlet_assignments WHERE distributor_org_id=$1", [org(req)]),
    pool.query("SELECT count(*)::int total,count(*) FILTER (WHERE status='ACTIVE')::int active FROM trade_relationships WHERE supplier_organisation_id=$1", [org(req)]),
    pool.query("SELECT count(*)::int total,count(*) FILTER (WHERE status='SUBMITTED')::int awaiting,count(*) FILTER (WHERE status='DISPATCHED')::int dispatched FROM trade_orders WHERE supplier_organisation_id=$1", [org(req)])
  ]);
  res.json({ data: { verificationStatus: profile.rows[0]?.verification_status ?? 'NOT_SUBMITTED', assignments: assignments.rows[0], relationships: relationships.rows[0], orders: orders.rows[0] } });
});

// Distributor order/dispatch history is limited to the authenticated supplier organisation.
distributorPortalRouter.get('/distributor-portal/orders', requirePermission('distributor:read'), async (req: any, res: any) => {
  const valid = await requireDistributor(org(req));
  if (!valid.rowCount) return fail(res, 'DISTRIBUTOR_ORGANISATION_REQUIRED', 'Active distributor organisation required', 403);
  const result = await pool.query(`SELECT t.*,b.display_name buyer_name,
    COALESCE((SELECT json_agg(json_build_object('productId',l.product_id,'quantity',l.quantity,'unitPrice',l.unit_price,'lineTotal',l.line_total)) FROM trade_order_lines l WHERE l.trade_order_id=t.id),'[]'::json) lines
    FROM trade_orders t JOIN organisations b ON b.id=t.buyer_organisation_id
    WHERE t.supplier_organisation_id=$1 ORDER BY t.created_at DESC LIMIT 200`, [org(req)]);
  res.json({ data: result.rows });
});
