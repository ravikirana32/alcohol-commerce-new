import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { app } from '../src/app.js';

const root = process.cwd();
const route = fs.readFileSync(path.join(root, 'src/routes/tradePortal.ts'), 'utf8');
const ecosystemRoute = fs.readFileSync(path.join(root, 'src/routes/ecosystem.ts'), 'utf8');
const migration = fs.readFileSync(path.join(root, 'src/db/306_trade_partner_review_governance.sql'), 'utf8');

describe('Platform trade partner governance', () => {
  it('requires matching brand/distributor organisation types and re-review after profile edits', () => {
    expect(route).toContain('PARTNER_TYPE_MISMATCH');
    expect(route).toContain("status='SUBMITTED',updated_at=NOW()");
  });

  it('requires platform-only review evidence and only reviews submitted profiles', () => {
    expect(route).toContain("'/platform/trade/profiles/:organisationId/review', requirePermission('platform:manage')");
    expect(route).toContain('reviewPartnerProfile(req, res)');
    expect(route).toContain('PLATFORM_ADMIN_REQUIRED');
    expect(route).toContain("decision: z.enum(['APPROVED','REJECTED'])");
    expect(route).toContain('reviewReference');
    expect(route).toContain('reviewNote');
    expect(route).toContain("profile.rows[0].status !== 'SUBMITTED'");
    expect(route).toContain('trade_partner_profile_reviews');
  });

  it('paginates and filters relationship oversight on the server', () => {
    expect(route).toContain('relationshipStatus');
    expect(route).toContain('relationshipQuery');
    expect(route).toContain('relationshipPagination');
    expect(route).toContain('ILIKE');
  });

  it('keeps new catalogue and orders behind active approved partner profiles', () => {
    expect(route).toContain("p.status='APPROVED' AND p.partner_type=o.organisation_type");
    expect(route).toContain("o.status='ACTIVE' AND o.organisation_type IN ('BRAND','DISTRIBUTOR')");
  });

  it('exposes partner profile, supplier discovery and owned catalogue workflows', () => {
    expect(route).toContain("get('/trade/profile'");
    expect(route).toContain("get('/trade/partners'");
    expect(route).toContain("get('/trade/catalogue/own'");
    expect(route).toContain("get('/trade/products/own'");
    expect(route).toContain('BUYER_ORGANISATION_REQUIRED');
  });

  it('scopes field visit discovery and visit history to assigned outlets and the representative', () => {
    expect(ecosystemRoute).toContain("get('/trade/visit-outlets',requirePermission('trade:visit')");
    expect(ecosystemRoute).toContain("get('/trade/visits',requirePermission('trade:visit')");
    expect(ecosystemRoute).toContain("assignment.status='ACTIVE'");
    expect(ecosystemRoute).toContain('visit.representative_id=$2');
  });

  it('stores immutable profile review evidence and supports rejected profiles', () => {
    expect(migration).toContain("'REJECTED'");
    expect(migration).toContain('prevent_trade_partner_review_mutation');
    expect(migration).toContain('BEFORE UPDATE OR DELETE ON trade_partner_profile_reviews');
  });

  it('rejects unauthenticated platform overview and review requests', async () => {
    const overview = await request(app).get('/api/v1/platform/trade/overview');
    const review = await request(app)
      .post('/api/v1/platform/trade/profiles/00000000-0000-4000-8000-000000000101/review')
      .send({ decision: 'APPROVED', reviewReference: 'TRD-REVIEW-01', reviewNote: 'Documents verified' });
    expect(overview.status).toBe(401);
    expect(review.status).toBe(401);
  });

  it('rejects unauthenticated partner and supplier catalogue reads', async () => {
    const profile = await request(app).get('/api/v1/trade/profile');
    const partners = await request(app).get('/api/v1/trade/partners');
    const catalogue = await request(app).get('/api/v1/trade/catalogue/own');
    const products = await request(app).get('/api/v1/trade/products/own');
    expect(profile.status).toBe(401);
    expect(partners.status).toBe(401);
    expect(catalogue.status).toBe(401);
    expect(products.status).toBe(401);
  });

  it('rejects unauthenticated field visit reads', async () => {
    const outlets = await request(app).get('/api/v1/trade/visit-outlets');
    const visits = await request(app).get('/api/v1/trade/visits');
    expect(outlets.status).toBe(401);
    expect(visits.status).toBe(401);
  });
});
