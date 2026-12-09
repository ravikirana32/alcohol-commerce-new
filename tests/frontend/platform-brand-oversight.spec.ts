import { expect, test } from '@playwright/test';

const organisationId = '00000000-0000-4000-8000-000000000201';
const secondOrganisationId = '00000000-0000-4000-8000-000000000202';
const campaignId = '00000000-0000-4000-8000-000000000401';
const secondCampaignId = '00000000-0000-4000-8000-000000000402';
const profile = {
  userId: '00000000-0000-4000-8000-000000000101',
  email: 'platform.admin@demo.acp.local',
  displayName: 'Platform Admin',
  isPlatformAdmin: true,
  organisationId: null,
  roleCode: 'PLATFORM_ADMIN',
  sessionId: '00000000-0000-4000-8000-000000000301',
  permissions: ['brand:read', 'brand:review'],
};

test('Platform Admin reviews brand profiles and campaigns with required evidence', async ({ page }) => {
  const profileStatuses: Record<string, string> = {
    [organisationId]: 'PENDING',
    [secondOrganisationId]: 'PENDING',
  };
  const campaignStatuses: Record<string, string> = {
    [campaignId]: 'SUBMITTED',
    [secondCampaignId]: 'SUBMITTED',
  };
  const reviewRequests: Array<{ path: string; body: Record<string, string> }> = [];
  const brandProfile = {
    organisation_id: organisationId,
    display_name: 'Demo Brand Org',
    legal_name: 'Demo Brand Limited',
    organisation_status: 'ACTIVE',
    brand_name: 'Demo Brand',
    verification_status: profileStatuses[organisationId],
    description: 'Demo brand profile',
    tagline: 'Good things, responsibly made',
    website: 'https://example.test',
    logo_uri: 'https://example.test/logo.png',
    contact_email: 'brand@example.test',
    contact_phone: '+91 90000 00000',
    updated_at: '2026-12-01T10:00:00Z',
  };
  const brandProfiles = [
    brandProfile,
    {
      ...brandProfile,
      organisation_id: secondOrganisationId,
      display_name: 'Second Brand Org',
      legal_name: 'Second Brand Limited',
      brand_name: 'Second Brand',
      verification_status: profileStatuses[secondOrganisationId],
      contact_email: 'second-brand@example.test',
    },
  ];
  const campaigns = [
    {
      id: campaignId,
      organisation_id: organisationId,
      brand_name: 'Demo Brand Org',
      name: 'Retail Launch',
      objective: 'Introduce the seasonal range to eligible outlets',
      status: campaignStatuses[campaignId],
      starts_at: null,
      ends_at: null,
      target_outlets: 3,
      claims: 0,
    },
    {
      id: secondCampaignId,
      organisation_id: secondOrganisationId,
      brand_name: 'Second Brand Org',
      name: 'Summer Sampling',
      objective: 'Sample products at partner outlets',
      status: campaignStatuses[secondCampaignId],
      starts_at: null,
      ends_at: null,
      target_outlets: 1,
      claims: 0,
    },
  ];

  await page.addInitScript(() => sessionStorage.setItem('acp_access_token', 'platform-brand-token'));
  await page.route('**/api/health/live', route => route.fulfill({ json: { status: 'live' } }));
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: { data: profile } }));
  await page.route('**/api/v1/platform/brand-portal/profiles', async route => {
    if (route.request().method() === 'GET') {
      return route.fulfill({ json: { data: brandProfiles.map(item => ({ ...item, verification_status: profileStatuses[item.organisation_id] })) } });
    }
    return route.fulfill({ status: 405, json: { error: { message: 'Method not allowed' } } });
  });
  await page.route('**/api/v1/platform/brand-portal/campaigns', async route => {
    if (route.request().method() === 'GET') {
      return route.fulfill({ json: { data: campaigns.map(item => ({ ...item, status: campaignStatuses[item.id] })) } });
    }
    return route.fulfill({ status: 405, json: { error: { message: 'Method not allowed' } } });
  });
  await page.route('**/api/v1/platform/brand-portal/profiles/*/review', async route => {
    const body = route.request().postDataJSON() as Record<string, string>;
    reviewRequests.push({ path: new URL(route.request().url()).pathname, body });
    const reviewedOrganisationId = new URL(route.request().url()).pathname.split('/').at(-2)!;
    profileStatuses[reviewedOrganisationId] = body.decision;
    return route.fulfill({ json: { data: { organisationId: reviewedOrganisationId, verificationStatus: body.decision } } });
  });
  await page.route('**/api/v1/platform/brand-portal/campaigns/*/review', async route => {
    const body = route.request().postDataJSON() as Record<string, string>;
    reviewRequests.push({ path: new URL(route.request().url()).pathname, body });
    const reviewedCampaignId = new URL(route.request().url()).pathname.split('/').at(-2)!;
    campaignStatuses[reviewedCampaignId] = body.decision;
    return route.fulfill({ json: { data: { id: reviewedCampaignId, status: body.decision } } });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Brands' }).click();
  await expect(page.getByRole('heading', { name: 'Brand directory' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Campaign review queue' })).toBeVisible();
  await expect(page.getByText('Profiles awaiting review')).toBeVisible();
  await expect(page.getByText('Retail Launch')).toBeVisible();

  await page.getByLabel('Search brands').fill('Demo Brand');
  await expect(page.getByText('Demo Brand Limited')).toBeVisible();
  await page.getByRole('button', { name: 'Verify' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Approve brand profile' })).toBeVisible();
  await dialog.getByLabel('Review reference').fill('BRAND-CASE-204');
  await dialog.getByRole('button', { name: 'Confirm approval' }).click();
  const verifiedProfileRow = page.getByRole('row').filter({ hasText: 'Demo Brand Limited' });
  await expect(verifiedProfileRow.getByText('VERIFIED', { exact: true })).toBeVisible();
  await expect(verifiedProfileRow.getByRole('button')).toHaveCount(0);

  await page.getByLabel('Search brands').fill('');
  const rejectedProfileRow = page.getByRole('row').filter({ hasText: 'Second Brand Limited' });
  await rejectedProfileRow.getByRole('button', { name: 'Reject' }).click();
  await dialog.getByLabel('Review reference').fill('BRAND-REJECT-204');
  await dialog.getByRole('button', { name: 'Confirm rejection' }).click();
  await expect(rejectedProfileRow.getByText('REJECTED', { exact: true })).toBeVisible();
  expect(reviewRequests[1].body).toMatchObject({ decision: 'REJECTED', reviewReference: 'BRAND-REJECT-204' });

  const retailCampaignRow = page.getByRole('row').filter({ hasText: 'Retail Launch' });
  await retailCampaignRow.getByRole('button', { name: 'Approve' }).click();
  await expect(dialog.getByLabel('Legal/compliance approval reference')).toBeVisible();
  await dialog.getByLabel('Review reference').fill('CAMPAIGN-CASE-204');
  await dialog.getByRole('button', { name: 'Confirm approval' }).click();
  await expect(dialog).toBeVisible();
  expect(reviewRequests).toHaveLength(2);
  await dialog.getByLabel('Legal/compliance approval reference').fill('LEGAL-APPROVAL-204');
  await dialog.getByRole('button', { name: 'Confirm approval' }).click();
  await expect(retailCampaignRow.getByText('APPROVED', { exact: true })).toBeVisible();
  await expect(retailCampaignRow.getByRole('button')).toHaveCount(0);
  expect(reviewRequests).toHaveLength(3);
  expect(reviewRequests[2].body).toMatchObject({
    decision: 'APPROVED',
    reviewReference: 'CAMPAIGN-CASE-204',
    legalApprovalReference: 'LEGAL-APPROVAL-204',
  });

  const rejectedCampaignRow = page.getByRole('row').filter({ hasText: 'Summer Sampling' });
  await rejectedCampaignRow.getByRole('button', { name: 'Reject' }).click();
  await dialog.getByLabel('Review reference').fill('CAMPAIGN-REJECT-204');
  await dialog.getByRole('button', { name: 'Confirm rejection' }).click();
  await expect(rejectedCampaignRow.getByText('REJECTED', { exact: true })).toBeVisible();
  expect(reviewRequests).toHaveLength(4);
  expect(reviewRequests[3].body).toMatchObject({ decision: 'REJECTED', reviewReference: 'CAMPAIGN-REJECT-204' });
});
