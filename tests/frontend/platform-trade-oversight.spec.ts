import { expect, test } from '@playwright/test';

const brandId = '00000000-0000-4000-8000-000000000201';
const distributorId = '00000000-0000-4000-8000-000000000202';
const profile = {
  userId: '00000000-0000-4000-8000-000000000101',
  email: 'platform.admin@demo.acp.local',
  displayName: 'Platform Admin',
  isPlatformAdmin: true,
  organisationId: null,
  roleCode: 'PLATFORM_ADMIN',
  sessionId: '00000000-0000-4000-8000-000000000301',
  permissions: ['platform:manage', 'trade:read', 'trade:manage'],
};

test('Platform Admin reviews submitted partner profiles and inspects paginated relationships', async ({ page }) => {
  const profileStatuses: Record<string, string> = { [brandId]: 'SUBMITTED', [distributorId]: 'SUBMITTED' };
  const reviews: Array<Record<string, string>> = [];
  const partners = [
    {
      organisation_id: brandId,
      display_name: 'Central Brand Org',
      legal_name: 'Central Brand Limited',
      organisation_type: 'BRAND',
      organisation_status: 'ACTIVE',
      partner_type: 'BRAND',
      public_name: 'Central Brand',
      profile_status: 'SUBMITTED',
      contact_email: 'brand@example.test',
      contact_phone: '+91 90000 00001',
      gstin: '29ABCDE1234F1Z5',
      updated_at: '2026-12-01T10:00:00Z',
      latest_review_decision: null,
      latest_review_reference: null,
      latest_review_note: null,
      latest_reviewed_at: null,
      latest_reviewer_name: null,
    },
    {
      organisation_id: distributorId,
      display_name: 'South Distributor Org',
      legal_name: 'South Distribution Limited',
      organisation_type: 'DISTRIBUTOR',
      organisation_status: 'ACTIVE',
      partner_type: 'DISTRIBUTOR',
      public_name: 'South Distributor',
      profile_status: 'SUBMITTED',
      contact_email: 'distributor@example.test',
      contact_phone: '+91 90000 00002',
      gstin: '29ABCDE1234F1Z6',
      updated_at: '2026-12-02T10:00:00Z',
      latest_review_decision: null,
      latest_review_reference: null,
      latest_review_note: null,
      latest_reviewed_at: null,
      latest_reviewer_name: null,
    },
  ];
  const allRelationships = Array.from({ length: 26 }, (_, index) => ({
    id: `relationship-${index + 1}`,
    status: index === 0 ? 'PENDING' : 'ACTIVE',
    requested_at: `2026-12-${String(26 - index).padStart(2, '0')}T10:00:00Z`,
    requested_by_name: 'Retail Owner',
    decided_at: index === 0 ? null : '2026-12-01T10:00:00Z',
    decided_by_name: index === 0 ? null : 'Supplier Admin',
    supplier_name: `Supplier ${String(index + 1).padStart(2, '0')}`,
    supplier_type: index % 2 === 0 ? 'BRAND' : 'DISTRIBUTOR',
    buyer_name: `Retail Buyer ${String(index + 1).padStart(2, '0')}`,
    buyer_type: 'RETAILER',
  }));

  await page.addInitScript(() => sessionStorage.setItem('acp_access_token', 'platform-trade-token'));
  await page.route('**/api/health/live', route => route.fulfill({ json: { status: 'live' } }));
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: { data: profile } }));
  await page.route('**/api/v1/platform/trade/overview**', route => {
    const url = new URL(route.request().url());
    const limit = Number(url.searchParams.get('limit') ?? 25);
    const offset = Number(url.searchParams.get('offset') ?? 0);
    const status = url.searchParams.get('relationshipStatus') ?? 'ALL';
    const query = (url.searchParams.get('relationshipQuery') ?? '').toLowerCase();
    const filteredRelationships = allRelationships.filter(relationship =>
      (status === 'ALL' || relationship.status === status)
      && (!query || `${relationship.supplier_name} ${relationship.buyer_name}`.toLowerCase().includes(query)));
    const relationshipRows = filteredRelationships.slice(offset, offset + limit);
    return route.fulfill({
      json: {
        data: {
          partners: partners.map(partner => ({ ...partner, profile_status: profileStatuses[partner.organisation_id] })),
          relationships: relationshipRows,
          relationshipPagination: { limit, offset, returned: relationshipRows.length, total: filteredRelationships.length },
        },
      },
    });
  });
  await page.route('**/api/v1/platform/trade/profiles/*/review', async route => {
    const body = route.request().postDataJSON() as Record<string, string>;
    const organisationId = new URL(route.request().url()).pathname.split('/').at(-2)!;
    profileStatuses[organisationId] = body.decision;
    reviews.push(body);
    return route.fulfill({ json: { data: { profile: { status: body.decision }, review: body } } });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Trade Partners', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Trade partner profiles' })).toBeVisible();
  await expect(page.getByText('Central Brand', { exact: true })).toBeVisible();

  await page.getByLabel('Search trade partners').fill('Central Brand');
  const brandRow = page.getByRole('row').filter({ hasText: 'Central Brand Limited' });
  await expect(brandRow.getByText('SUBMITTED', { exact: true })).toBeVisible();
  await expect(brandRow.getByRole('button', { name: 'Verify' })).toBeVisible();
  await expect(brandRow.getByRole('button', { name: 'Reject' })).toBeVisible();
  await brandRow.getByRole('button', { name: 'Verify' }).click();
  const reviewDialog = page.getByRole('dialog');
  await expect(reviewDialog.getByRole('heading', { name: 'Verify partner profile' })).toBeVisible();
  await reviewDialog.getByLabel('Review reference').fill('TRD-APPROVAL-01');
  await reviewDialog.getByLabel('Review note').fill('Business and tax registration documents verified');
  await reviewDialog.getByRole('button', { name: 'Confirm verification' }).click();
  await expect(brandRow.getByText('APPROVED', { exact: true })).toBeVisible();
  await expect(brandRow.getByRole('button')).toHaveCount(0);

  await page.getByLabel('Search trade partners').fill('');
  const distributorRow = page.getByRole('row').filter({ hasText: 'South Distribution Limited' });
  await distributorRow.getByRole('button', { name: 'Reject' }).click();
  const rejectionDialog = page.getByRole('dialog');
  await rejectionDialog.getByLabel('Review reference').fill('TRD-REJECTION-02');
  await rejectionDialog.getByLabel('Review note').fill('Current wholesale licence evidence is incomplete');
  await rejectionDialog.getByRole('button', { name: 'Confirm rejection' }).click();
  await expect(distributorRow.getByText('REJECTED', { exact: true })).toBeVisible();
  await expect(distributorRow.getByRole('button')).toHaveCount(0);
  expect(reviews).toHaveLength(2);
  expect(reviews[0]).toMatchObject({ decision: 'APPROVED', reviewReference: 'TRD-APPROVAL-01' });
  expect(reviews[1]).toMatchObject({ decision: 'REJECTED', reviewReference: 'TRD-REJECTION-02' });

  await page.getByLabel('Trade relationship status').selectOption('PENDING');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  const pendingRelationship = page.getByRole('row').filter({ hasText: 'Supplier 01' });
  await expect(pendingRelationship.getByText('PENDING', { exact: true })).toBeVisible();
  await expect(pendingRelationship.getByRole('button')).toHaveCount(0);
  const activeRelationship = page.getByRole('row').filter({ hasText: 'Supplier 02' });
  await expect(activeRelationship.getByText('ACTIVE', { exact: true })).toBeVisible();
  await expect(activeRelationship.getByRole('button')).toHaveCount(0);
  await page.getByLabel('Trade relationship status').selectOption('ALL');
  await page.getByLabel('Search trade relationships').fill('Supplier 01');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByText('Showing 1–1 of 1')).toBeVisible();
  await page.getByLabel('Search trade relationships').fill('');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Supplier 26' })).toBeVisible();
  await expect(page.getByText('Showing 26–26 of 26')).toBeVisible();
});
