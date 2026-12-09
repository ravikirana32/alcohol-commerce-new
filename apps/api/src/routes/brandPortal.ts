import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { authenticate } from '../middleware/authenticate.js';
import { requireOrgScope } from '../middleware/requireOrgScope.js';
import { requirePermission } from '../middleware/requirePermission.js';
import { requireEntitlement } from '../middleware/requireEntitlement.js';
import { assertBrandCampaignTransition, validateBrandClaim, type BrandCampaignStatus } from '../services/brandPortalPolicy.js';

export const brandPortalRouter = Router();
brandPortalRouter.use(authenticate, requireOrgScope, requireEntitlement('brand_portal'));
const uuid = z.string().uuid();
const org = (req: any) => req.auth.organisationId as string;
const fail = (res: any, code: string, message: string, status = 400) => res.status(status).json({ error: { code, message } });
const ensureBrand = async (organisationId: string) => {
  const r = await pool.query("SELECT id FROM organisations WHERE id=$1 AND organisation_type='BRAND' AND status='ACTIVE'", [organisationId]);
  return Boolean(r.rowCount);
};
const audit = (client: any, organisationId: string, userId: string, event: string, type: string, id: string, metadata: object = {}) =>
  client.query('INSERT INTO brand_portal_audit_events(organisation_id,actor_user_id,event_type,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5,$6)', [organisationId,userId,event,type,id,JSON.stringify(metadata)]);

brandPortalRouter.get('/platform/brand-portal/profiles', requirePermission('brand:read'), async (req: any, res: any) => {
  if (!req.auth?.isPlatformAdmin) return fail(res,'PLATFORM_ADMIN_REQUIRED','Platform administrator required',403);
  const profiles = await pool.query(`SELECT o.id organisation_id,o.display_name,o.legal_name,o.status organisation_status,
      p.id profile_id,p.brand_name,p.verification_status,p.description,p.tagline,p.website,p.logo_uri,
      p.contact_email,p.contact_phone,p.updated_at
    FROM organisations o LEFT JOIN brand_profiles p ON p.organisation_id=o.id
    WHERE o.organisation_type='BRAND' ORDER BY o.display_name`);
  res.json({data:profiles.rows});
});

brandPortalRouter.get('/platform/brand-portal/campaigns', requirePermission('brand:review'), async (req: any, res: any) => {
  if (!req.auth?.isPlatformAdmin) return fail(res,'PLATFORM_ADMIN_REQUIRED','Platform administrator required',403);
  const campaigns = await pool.query(`SELECT c.id,c.organisation_id,o.display_name brand_name,c.name,c.objective,c.status,
      c.starts_at,c.ends_at,c.created_at,COUNT(DISTINCT co.outlet_id)::int target_outlets,
      COUNT(DISTINCT cl.id)::int claims
    FROM brand_campaigns c JOIN organisations o ON o.id=c.organisation_id
    LEFT JOIN brand_campaign_outlets co ON co.campaign_id=c.id
    LEFT JOIN brand_campaign_claims cl ON cl.campaign_id=c.id
    WHERE o.organisation_type='BRAND'
    GROUP BY c.id,o.display_name ORDER BY c.created_at DESC`);
  res.json({data:campaigns.rows});
});

brandPortalRouter.get('/brand-portal/overview', requirePermission('brand:read'), async (req: any, res: any) => {
  if (!(await ensureBrand(org(req)))) return fail(res,'BRAND_ORGANISATION_REQUIRED','Brand organisation required',403);
  const [profile,campaigns,claims,assets] = await Promise.all([
    pool.query('SELECT * FROM brand_profiles WHERE organisation_id=$1',[org(req)]),
    pool.query('SELECT status,COUNT(*)::int count FROM brand_campaigns WHERE organisation_id=$1 GROUP BY status',[org(req)]),
    pool.query('SELECT status,COUNT(*)::int count FROM brand_campaign_claims WHERE brand_organisation_id=$1 GROUP BY status',[org(req)]),
    pool.query('SELECT COUNT(*)::int count FROM brand_assets WHERE organisation_id=$1',[org(req)])
  ]);
  res.json({data:{profile:profile.rows[0]??null,campaigns:campaigns.rows,claims:claims.rows,assetCount:assets.rows[0]?.count??0}});
});

brandPortalRouter.get('/brand-portal/profile', requirePermission('brand:read'), async (req: any,res: any)=>{
  if (!(await ensureBrand(org(req)))) return fail(res,'BRAND_ORGANISATION_REQUIRED','Brand organisation required',403);
  const r=await pool.query('SELECT * FROM brand_profiles WHERE organisation_id=$1',[org(req)]); res.json({data:r.rows[0]??null});
});
brandPortalRouter.put('/brand-portal/profile', requirePermission('brand:manage'), async(req: any,res: any)=>{
  if (!(await ensureBrand(org(req)))) return fail(res,'BRAND_ORGANISATION_REQUIRED','Brand organisation required',403);
  const parsed=z.object({brandName:z.string().trim().min(2).max(160),description:z.string().max(2000).optional(),tagline:z.string().max(180).optional(),website:z.string().url().optional(),logoUri:z.string().max(500).regex(/^(https:\/\/|s3:\/\/)/i).optional(),contactEmail:z.string().email().optional(),contactPhone:z.string().max(30).optional()}).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:parsed.error.flatten()});
  const d=parsed.data,c=await pool.connect();
  try { await c.query('BEGIN');
    const r=await c.query(`INSERT INTO brand_profiles(organisation_id,brand_name,description,tagline,website,logo_uri,contact_email,contact_phone,verification_status)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,'PENDING') ON CONFLICT(organisation_id) DO UPDATE SET brand_name=EXCLUDED.brand_name,description=EXCLUDED.description,tagline=EXCLUDED.tagline,website=EXCLUDED.website,logo_uri=EXCLUDED.logo_uri,contact_email=EXCLUDED.contact_email,contact_phone=EXCLUDED.contact_phone,verification_status='PENDING',updated_at=NOW() RETURNING *`,
      [org(req),d.brandName,d.description??null,d.tagline??null,d.website??null,d.logoUri??null,d.contactEmail??null,d.contactPhone??null]);
    await audit(c,org(req),req.auth.userId,'PROFILE_UPDATED','BRAND_PROFILE',r.rows[0].id); await c.query('COMMIT'); res.json({data:r.rows[0]});
  } catch(e){await c.query('ROLLBACK');throw e;} finally{c.release();}
});

brandPortalRouter.post('/platform/brand-portal/profiles/:organisationId/review', requirePermission('brand:review'), async(req: any,res: any)=>{
  if(!req.auth?.isPlatformAdmin)return fail(res,'PLATFORM_ADMIN_REQUIRED','Platform administrator required',403);
  if(!uuid.safeParse(req.params.organisationId).success)return fail(res,'INVALID_ORGANISATION_ID','Invalid organisation id');
  const parsed=z.object({decision:z.enum(['VERIFIED','REJECTED']),reviewReference:z.string().trim().min(4).max(120)}).safeParse(req.body);if(!parsed.success)return res.status(400).json({error:parsed.error.flatten()});
  const c=await pool.connect();try{await c.query('BEGIN');const profile=await c.query(`SELECT p.id,p.verification_status FROM brand_profiles p
      JOIN organisations o ON o.id=p.organisation_id WHERE p.organisation_id=$1 AND o.organisation_type='BRAND' FOR UPDATE OF p`,[req.params.organisationId]);if(!profile.rowCount){await c.query('ROLLBACK');return fail(res,'BRAND_PROFILE_NOT_FOUND','Brand profile not found',404);}
    if(profile.rows[0].verification_status!=='PENDING'){await c.query('ROLLBACK');return fail(res,'PROFILE_NOT_PENDING','Only pending brand profiles can be reviewed',409);}
    await c.query('UPDATE brand_profiles SET verification_status=$1,updated_at=NOW() WHERE organisation_id=$2',[parsed.data.decision==='VERIFIED'?'VERIFIED':'REJECTED',req.params.organisationId]);
    await c.query('INSERT INTO brand_profile_reviews(organisation_id,decision,review_reference,reviewer_user_id) VALUES($1,$2,$3,$4)',[req.params.organisationId,parsed.data.decision,parsed.data.reviewReference,req.auth.userId]);
    await audit(c,req.params.organisationId,req.auth.userId,'PROFILE_REVIEWED','BRAND_PROFILE',profile.rows[0].id,{decision:parsed.data.decision,reviewReference:parsed.data.reviewReference});await c.query('COMMIT');res.json({data:{organisationId:req.params.organisationId,verificationStatus:parsed.data.decision}});
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
});
brandPortalRouter.get('/brand-portal/assets', requirePermission('brand:read'), async(req: any,res: any)=>{
  if (!(await ensureBrand(org(req)))) return fail(res,'BRAND_ORGANISATION_REQUIRED','Brand organisation required',403);
  const r=await pool.query('SELECT * FROM brand_assets WHERE organisation_id=$1 ORDER BY created_at DESC',[org(req)]);res.json({data:r.rows});
});
brandPortalRouter.post('/brand-portal/assets', requirePermission('brand:manage'), async(req: any,res: any)=>{
  if (!(await ensureBrand(org(req)))) return fail(res,'BRAND_ORGANISATION_REQUIRED','Brand organisation required',403);
  const parsed=z.object({assetUri:z.string().trim().max(500).regex(/^(https:\/\/|s3:\/\/)/i),assetType:z.enum(['LOGO','PRODUCT_IMAGE','CAMPAIGN_CREATIVE','DOCUMENT']),campaignId:uuid.optional()}).safeParse(req.body);if(!parsed.success)return res.status(400).json({error:parsed.error.flatten()});
  if(parsed.data.campaignId){const campaign=await pool.query('SELECT id FROM brand_campaigns WHERE id=$1 AND organisation_id=$2',[parsed.data.campaignId,org(req)]);if(!campaign.rowCount)return fail(res,'CAMPAIGN_NOT_FOUND','Campaign not found for this brand',404);}
  const r=await pool.query('INSERT INTO brand_assets(organisation_id,campaign_id,asset_uri,asset_type) VALUES($1,$2,$3,$4) RETURNING *',[org(req),parsed.data.campaignId??null,parsed.data.assetUri,parsed.data.assetType]);
  await pool.query("INSERT INTO brand_portal_audit_events(organisation_id,actor_user_id,event_type,entity_type,entity_id) VALUES($1,$2,'ASSET_REGISTERED','BRAND_ASSET',$3)",[org(req),req.auth.userId,r.rows[0].id]);res.status(201).json({data:r.rows[0]});
});

brandPortalRouter.get('/brand-portal/eligible-outlets', requirePermission('brand:read'), async(req: any,res: any)=>{
  if (!(await ensureBrand(org(req)))) return fail(res,'BRAND_ORGANISATION_REQUIRED','Brand organisation required',403);
  const r=await pool.query(`SELECT o.id outlet_id,o.name outlet_name,o.state_code,o.district,org.id buyer_organisation_id,org.display_name buyer_name
    FROM trade_relationships tr JOIN outlets o ON o.organisation_id=tr.buyer_organisation_id JOIN organisations org ON org.id=o.organisation_id
    WHERE tr.supplier_organisation_id=$1 AND tr.status='ACTIVE' AND o.status='ACTIVE' AND org.status='ACTIVE'
    ORDER BY org.display_name,o.name`,[org(req)]); res.json({data:r.rows});
});

brandPortalRouter.get('/brand-portal/campaigns', requirePermission('brand:read'), async(req: any,res: any)=>{
  if (!(await ensureBrand(org(req)))) return fail(res,'BRAND_ORGANISATION_REQUIRED','Brand organisation required',403);
  const r=await pool.query(`SELECT c.*,COUNT(DISTINCT co.outlet_id)::int target_outlets,COUNT(DISTINCT cl.id)::int claims
    FROM brand_campaigns c LEFT JOIN brand_campaign_outlets co ON co.campaign_id=c.id
    LEFT JOIN brand_campaign_claims cl ON cl.campaign_id=c.id
    WHERE c.organisation_id=$1 GROUP BY c.id ORDER BY c.created_at DESC`,[org(req)]); res.json({data:r.rows});
});
brandPortalRouter.post('/brand-portal/campaigns', requirePermission('brand:manage'), async(req: any,res: any)=>{
  if (!(await ensureBrand(org(req)))) return fail(res,'BRAND_ORGANISATION_REQUIRED','Brand organisation required',403);
  const parsed=z.object({name:z.string().trim().min(2).max(160),objective:z.string().trim().min(2).max(1000),startsAt:z.string().datetime().optional(),endsAt:z.string().datetime().optional(),outletIds:z.array(uuid).min(1).max(500)}).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:parsed.error.flatten()});
  const d=parsed.data;if(d.startsAt&&d.endsAt&&new Date(d.endsAt)<=new Date(d.startsAt))return fail(res,'INVALID_CAMPAIGN_WINDOW','Campaign end must be after start');
  const c=await pool.connect();try{await c.query('BEGIN');
    const ids=[...new Set(d.outletIds)];
    if(ids.length){const eligible=await c.query(`SELECT o.id FROM outlets o JOIN trade_relationships tr ON tr.buyer_organisation_id=o.organisation_id
      WHERE o.id=ANY($1::uuid[]) AND o.status='ACTIVE' AND tr.supplier_organisation_id=$2 AND tr.status='ACTIVE' FOR SHARE OF o`,[ids,org(req)]);
      if(eligible.rowCount!==ids.length){await c.query('ROLLBACK');return fail(res,'OUTLET_NOT_ELIGIBLE','Every target outlet must be active and covered by an active brand trade relationship',403);}}
    const created=await c.query(`INSERT INTO brand_campaigns(organisation_id,name,objective,starts_at,ends_at,created_by,status) VALUES($1,$2,$3,$4,$5,$6,'DRAFT') RETURNING *`,[org(req),d.name,d.objective,d.startsAt??null,d.endsAt??null,req.auth.userId]);
    for(const id of ids)await c.query('INSERT INTO brand_campaign_outlets(campaign_id,outlet_id) VALUES($1,$2)',[created.rows[0].id,id]);
    await audit(c,org(req),req.auth.userId,'CAMPAIGN_CREATED','BRAND_CAMPAIGN',created.rows[0].id,{targetOutletCount:ids.length});await c.query('COMMIT');res.status(201).json({data:created.rows[0]});
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
});
brandPortalRouter.post('/brand-portal/campaigns/:campaignId/submit', requirePermission('brand:manage'), async(req: any,res: any)=>{
  if(!uuid.safeParse(req.params.campaignId).success)return fail(res,'INVALID_CAMPAIGN_ID','Invalid campaign id');
  const r=await pool.query("UPDATE brand_campaigns SET status='SUBMITTED',updated_at=NOW() WHERE id=$1 AND organisation_id=$2 AND status='DRAFT' RETURNING *",[req.params.campaignId,org(req)]);
  if(!r.rowCount)return fail(res,'CAMPAIGN_NOT_DRAFT','Draft campaign not found',404);
  await pool.query("INSERT INTO brand_portal_audit_events(organisation_id,actor_user_id,event_type,entity_type,entity_id) VALUES($1,$2,'CAMPAIGN_SUBMITTED','BRAND_CAMPAIGN',$3)",[org(req),req.auth.userId,r.rows[0].id]);res.json({data:r.rows[0]});
});
brandPortalRouter.post('/platform/brand-portal/campaigns/:campaignId/review', requirePermission('brand:review'), async(req: any,res: any)=>{
  if(!req.auth?.isPlatformAdmin)return fail(res,'PLATFORM_ADMIN_REQUIRED','Platform administrator required',403);
  if(!uuid.safeParse(req.params.campaignId).success)return fail(res,'INVALID_CAMPAIGN_ID','Invalid campaign id');
  const parsed=z.object({decision:z.enum(['APPROVED','REJECTED','PAUSED']),reviewReference:z.string().trim().min(4).max(120),legalApprovalReference:z.string().trim().min(4).max(120).optional()}).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:parsed.error.flatten()});
  const d=parsed.data;if(d.decision==='APPROVED'&&!d.legalApprovalReference)return fail(res,'LEGAL_APPROVAL_REQUIRED','Legal/compliance approval reference is required');
  const c=await pool.connect();try{await c.query('BEGIN');
    const current=await c.query(`SELECT campaign.* FROM brand_campaigns campaign
      JOIN organisations organisation ON organisation.id=campaign.organisation_id
      WHERE campaign.id=$1 AND organisation.organisation_type='BRAND' FOR UPDATE OF campaign`,[req.params.campaignId]);if(!current.rowCount){await c.query('ROLLBACK');return fail(res,'CAMPAIGN_NOT_FOUND','Campaign not found',404);}
    try{assertBrandCampaignTransition(current.rows[0].status as BrandCampaignStatus,d.decision,d.legalApprovalReference);}catch(e){await c.query('ROLLBACK');return fail(res,'INVALID_CAMPAIGN_TRANSITION',e instanceof Error?e.message:'Invalid transition',409);}
    const updated=await c.query('UPDATE brand_campaigns SET status=$1,updated_at=NOW() WHERE id=$2 RETURNING *',[d.decision,req.params.campaignId]);
    await c.query(`INSERT INTO brand_campaign_reviews(campaign_id,organisation_id,decision,review_reference,legal_approval_reference,reviewer_user_id) VALUES($1,$2,$3,$4,$5,$6)`,[req.params.campaignId,current.rows[0].organisation_id,d.decision,d.reviewReference,d.legalApprovalReference??null,req.auth.userId]);
    await audit(c,current.rows[0].organisation_id,req.auth.userId,'CAMPAIGN_REVIEWED','BRAND_CAMPAIGN',req.params.campaignId,{decision:d.decision,reviewReference:d.reviewReference});await c.query('COMMIT');res.json({data:updated.rows[0]});
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
});
brandPortalRouter.post('/brand-portal/campaigns/:campaignId/activate', requirePermission('brand:manage'), async(req: any,res: any)=>{
  const c=await pool.connect();try{await c.query('BEGIN');
    const current=await c.query('SELECT * FROM brand_campaigns WHERE id=$1 AND organisation_id=$2 FOR UPDATE',[req.params.campaignId,org(req)]);
    if(!current.rowCount){await c.query('ROLLBACK');return fail(res,'CAMPAIGN_NOT_FOUND','Campaign not found',404);}
    const review=await c.query("SELECT legal_approval_reference,decision FROM brand_campaign_reviews WHERE campaign_id=$1 ORDER BY reviewed_at DESC LIMIT 1",[req.params.campaignId]);
    try{assertBrandCampaignTransition(current.rows[0].status as BrandCampaignStatus,'ACTIVE',review.rows[0]?.decision==='APPROVED'?review.rows[0]?.legal_approval_reference:undefined);}catch(e){await c.query('ROLLBACK');return fail(res,'CAMPAIGN_NOT_ACTIVATABLE',e instanceof Error?e.message:'Campaign cannot be activated',409);}
    const r=await c.query("UPDATE brand_campaigns SET status='ACTIVE',updated_at=NOW() WHERE id=$1 RETURNING *",[req.params.campaignId]);await audit(c,org(req),req.auth.userId,'CAMPAIGN_ACTIVATED','BRAND_CAMPAIGN',req.params.campaignId);await c.query('COMMIT');res.json({data:r.rows[0]});
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
});

brandPortalRouter.get('/brand-portal/available-campaigns', requirePermission('brand:claim'), async(req: any,res: any)=>{
  const r=await pool.query(`SELECT c.id campaign_id,c.name,c.objective,c.starts_at,c.ends_at,o.id outlet_id,o.name outlet_name
    FROM outlets o JOIN brand_campaign_outlets co ON co.outlet_id=o.id JOIN brand_campaigns c ON c.id=co.campaign_id
    JOIN trade_relationships tr ON tr.supplier_organisation_id=c.organisation_id AND tr.buyer_organisation_id=o.organisation_id
    WHERE o.organisation_id=$1 AND o.status='ACTIVE' AND c.status='ACTIVE' AND tr.status='ACTIVE'
      AND (c.starts_at IS NULL OR c.starts_at<=NOW()) AND (c.ends_at IS NULL OR c.ends_at>NOW())
    ORDER BY c.starts_at NULLS LAST,c.name,o.name`,[org(req)]);res.json({data:r.rows});
});
brandPortalRouter.get('/brand-portal/my-claims', requirePermission('brand:claim'), async(req: any,res: any)=>{
  const r=await pool.query(`SELECT cl.*,c.name campaign_name,o.name outlet_name FROM brand_campaign_claims cl
    JOIN brand_campaigns c ON c.id=cl.campaign_id JOIN outlets o ON o.id=cl.outlet_id
    WHERE cl.outlet_organisation_id=$1 ORDER BY cl.submitted_at DESC`,[org(req)]);res.json({data:r.rows});
});

brandPortalRouter.get('/brand-portal/claims', requirePermission('brand:read'), async(req: any,res: any)=>{
  if (!(await ensureBrand(org(req)))) return fail(res,'BRAND_ORGANISATION_REQUIRED','Brand organisation required',403);
  const r=await pool.query(`SELECT cl.*,c.name campaign_name,o.name outlet_name,bo.display_name outlet_organisation_name
    FROM brand_campaign_claims cl JOIN brand_campaigns c ON c.id=cl.campaign_id JOIN outlets o ON o.id=cl.outlet_id
    JOIN organisations bo ON bo.id=cl.outlet_organisation_id WHERE cl.brand_organisation_id=$1 ORDER BY cl.submitted_at DESC`,[org(req)]);res.json({data:r.rows});
});
brandPortalRouter.post('/brand-portal/campaigns/:campaignId/claims', requirePermission('brand:claim'), async(req: any,res: any)=>{
  const parsed=z.object({outletId:uuid,claimReference:z.string().trim().min(2).max(80),requestedBenefit:z.number().nonnegative(),currencyCode:z.string().regex(/^[A-Z]{3}$/).default('INR'),evidence:z.array(z.string().max(500)).min(1).max(10)}).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:parsed.error.flatten()});
  try{validateBrandClaim(parsed.data);}catch(e){return fail(res,'INVALID_CLAIM',e instanceof Error?e.message:'Invalid claim');}
  const c=await pool.connect();try{await c.query('BEGIN');
    const campaign=await c.query("SELECT id,organisation_id FROM brand_campaigns WHERE id=$1 AND status='ACTIVE' FOR SHARE",[req.params.campaignId]);if(!campaign.rowCount){await c.query('ROLLBACK');return fail(res,'ACTIVE_CAMPAIGN_REQUIRED','Active campaign not found',404);}
    const outlet=await c.query(`SELECT o.id,o.organisation_id FROM outlets o JOIN trade_relationships tr ON tr.buyer_organisation_id=o.organisation_id
      WHERE o.id=$1 AND o.organisation_id=$2 AND o.status='ACTIVE' AND tr.supplier_organisation_id=$3 AND tr.status='ACTIVE'`,[parsed.data.outletId,org(req),campaign.rows[0].organisation_id]);
    if(!outlet.rowCount){await c.query('ROLLBACK');return fail(res,'OUTLET_NOT_ELIGIBLE','Outlet must belong to this organisation and have an active relationship with the campaign brand',403);}
    const targeted=await c.query('SELECT 1 FROM brand_campaign_outlets WHERE campaign_id=$1 AND outlet_id=$2',[req.params.campaignId,parsed.data.outletId]);if(!targeted.rowCount){await c.query('ROLLBACK');return fail(res,'OUTLET_NOT_TARGETED','Outlet is not targeted by this campaign',403);}
    const d=parsed.data;const r=await c.query(`INSERT INTO brand_campaign_claims(campaign_id,brand_organisation_id,outlet_id,outlet_organisation_id,claim_reference,requested_benefit,currency_code,evidence,submitted_by)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,[req.params.campaignId,campaign.rows[0].organisation_id,d.outletId,org(req),d.claimReference,d.requestedBenefit,d.currencyCode,JSON.stringify(d.evidence),req.auth.userId]);
    await audit(c,org(req),req.auth.userId,'CAMPAIGN_CLAIM_SUBMITTED','BRAND_CAMPAIGN_CLAIM',r.rows[0].id);await c.query('COMMIT');res.status(201).json({data:r.rows[0],note:'Evidence claim recorded only; no payable or payout was created.'});
  }catch(e:any){await c.query('ROLLBACK');if(e?.code==='23505')return fail(res,'DUPLICATE_CLAIM','This claim reference already exists for the campaign and outlet',409);throw e;}finally{c.release();}
});
brandPortalRouter.post('/brand-portal/claims/:claimId/review', requirePermission('brand:manage'), async(req: any,res: any)=>{
  const parsed=z.object({decision:z.enum(['APPROVED','REJECTED']),reviewNote:z.string().trim().min(3).max(1000)}).safeParse(req.body);if(!parsed.success)return res.status(400).json({error:parsed.error.flatten()});
  const c=await pool.connect();try{await c.query('BEGIN');
    const r=await c.query(`UPDATE brand_campaign_claims SET status=$1,reviewed_by=$2,review_note=$3,reviewed_at=NOW()
      WHERE id=$4 AND brand_organisation_id=$5 AND status='SUBMITTED' RETURNING *`,[parsed.data.decision,req.auth.userId,parsed.data.reviewNote,req.params.claimId,org(req)]);
    if(!r.rowCount){await c.query('ROLLBACK');return fail(res,'CLAIM_NOT_PENDING','Pending claim not found for this brand',404);}
    await c.query('INSERT INTO brand_campaign_claim_reviews(claim_id,brand_organisation_id,decision,review_note,reviewer_user_id) VALUES($1,$2,$3,$4,$5)',[r.rows[0].id,org(req),parsed.data.decision,parsed.data.reviewNote,req.auth.userId]);
    await audit(c,org(req),req.auth.userId,'CLAIM_REVIEWED','BRAND_CAMPAIGN_CLAIM',r.rows[0].id,{decision:parsed.data.decision});await c.query('COMMIT');res.json({data:r.rows[0],note:'Claim decision recorded; no financial settlement was triggered.'});
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
});
