import { expect, test } from '@playwright/test';

const distributorId = '00000000-0000-4000-8000-000000000201';
const outletId = '00000000-0000-4000-8000-000000000401';
const assignmentId = '00000000-0000-4000-8000-000000000501';
const rejectedDistributorId = '00000000-0000-4000-8000-000000000202';
const profile = {
  userId: '00000000-0000-4000-8000-000000000101',
  email: 'platform.admin@demo.acp.local',
  displayName: 'Platform Admin',
  isPlatformAdmin: true,
  organisationId: null,
  roleCode: 'PLATFORM_ADMIN',
  sessionId: '00000000-0000-4000-8000-000000000301',
  permissions: ['distributor:read', 'distributor:review', 'distributor:manage'],
};

test('Platform Admin reviews distributor profiles and manages audited outlet assignments', async ({ page }) => {
  let verificationStatus = 'PENDING';
  let rejectedProfileStatus = 'PENDING';
  let assignmentStatus = '';
  let territoryCode = '';
  let assignmentNote = '';
  const assignmentRequests: Array<Record<string, string>> = [];
  const distributor = {
    organisation_id: distributorId,
    display_name: 'Demo Distribution Org',
    legal_name: 'Demo Distribution Limited',
    organisation_status: 'ACTIVE',
    public_name: 'Demo Distribution',
    gstin: '29ABCDE1234F1Z5',
    contact_email: 'dispatch@example.test',
    contact_phone: '+91 90000 00000',
    verification_status: verificationStatus,
    updated_at: '2026-12-01T10:00:00Z',
    active_assignments: 0,
  };
  const outlet = {
    outlet_id: outletId,
    outlet_code: 'RET-001',
    outlet_name: 'Central Retail Outlet',
    state_code: 'KA',
    district: 'Bengaluru',
    buyer_organisation_id: '00000000-0000-4000-8000-000000000301',
    buyer_name: 'Central Retail',
    buyer_type: 'RETAILER',
  };
  const rejectedDistributor = {
    ...distributor,
    organisation_id: rejectedDistributorId,
    display_name: 'Pending Regional Distributor',
    legal_name: 'Pending Regional Distribution Limited',
  };
  const currentAssignment = () => assignmentStatus ? [{
    assignment_id: assignmentId,
    outlet_id: outletId,
    outlet_code: outlet.outlet_code,
    outlet_name: outlet.outlet_name,
    buyer_name: outlet.buyer_name,
    buyer_type: outlet.buyer_type,
    territory_code: territoryCode,
    assignment_note: assignmentNote,
    assignment_status: assignmentStatus,
    updated_at: '2026-12-01T10:00:00Z',
  }] : [];

  await page.addInitScript(() => sessionStorage.setItem('acp_access_token', 'platform-distributor-token'));
  await page.route('**/api/health/live', route => route.fulfill({ json: { status: 'live' } }));
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: { data: profile } }));
  await page.route('**/api/v1/platform/distributor-portal', route => route.fulfill({
    json: { data: [
      { ...distributor, verification_status: verificationStatus, active_assignments: assignmentStatus === 'ACTIVE' ? 1 : 0 },
      { ...rejectedDistributor, verification_status: rejectedProfileStatus, active_assignments: 0 },
    ] },
  }));
  await page.route('**/api/v1/platform/distributor-portal/outlets', route => route.fulfill({ json: { data: [outlet] } }));
  await page.route(`**/api/v1/platform/distributor-portal/${distributorId}/assignments`, route => route.fulfill({ json: { data: currentAssignment() } }));
  await page.route(`**/api/v1/platform/distributor-portal/${distributorId}/review`, async route => {
    const body = route.request().postDataJSON() as Record<string, string>;
    verificationStatus = body.decision;
    return route.fulfill({ json: { data: { organisationId: distributorId, decision: verificationStatus } } });
  });
  await page.route(`**/api/v1/platform/distributor-portal/${rejectedDistributorId}/review`, async route => {
    const body = route.request().postDataJSON() as Record<string, string>;
    rejectedProfileStatus = body.decision;
    return route.fulfill({ json: { data: { organisationId: rejectedDistributorId, decision: rejectedProfileStatus } } });
  });
  await page.route('**/api/v1/platform/distributor-assignments', async route => {
    const body = route.request().postDataJSON() as Record<string, string>;
    assignmentRequests.push(body);
    assignmentStatus = 'ACTIVE';
    territoryCode = body.territoryCode ?? '';
    assignmentNote = body.assignmentNote;
    return route.fulfill({ status: 201, json: { data: { id: assignmentId, status: assignmentStatus } } });
  });
  await page.route(`**/api/v1/platform/distributor-portal/${distributorId}/assignments/${assignmentId}/revoke`, async route => {
    const body = route.request().postDataJSON() as Record<string, string>;
    assignmentRequests.push(body);
    assignmentStatus = 'REVOKED';
    assignmentNote = body.reason;
    return route.fulfill({ json: { data: { id: assignmentId, status: assignmentStatus } } });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Distributors' }).click();
  await expect(page.getByRole('heading', { name: 'Distributor directory' })).toBeVisible();
  const distributorRow = page.getByRole('row').filter({ hasText: 'Demo Distribution Limited' });
  await expect(distributorRow.getByText('PENDING', { exact: true })).toBeVisible();
  await distributorRow.getByRole('button', { name: 'Verify' }).click();

  const reviewDialog = page.getByRole('dialog');
  await reviewDialog.getByLabel('Review reference').fill('DIST-REVIEW-638');
  await reviewDialog.getByLabel('Review note').fill('Registration and business evidence reviewed');
  await reviewDialog.getByRole('button', { name: 'Confirm verification' }).click();
  await expect(distributorRow.getByText('VERIFIED', { exact: true })).toBeVisible();
  await expect(distributorRow.getByRole('button', { name: 'Verify' })).toHaveCount(0);

  const rejectedRow = page.getByRole('row').filter({ hasText: 'Pending Regional Distribution Limited' });
  await rejectedRow.getByRole('button', { name: 'Reject' }).click();
  const rejectionDialog = page.getByRole('dialog');
  await rejectionDialog.getByLabel('Review reference').fill('DIST-REJECT-638');
  await rejectionDialog.getByLabel('Review note').fill('Required registration evidence was not provided');
  await rejectionDialog.getByRole('button', { name: 'Confirm rejection' }).click();
  await expect(rejectedRow.getByText('REJECTED', { exact: true })).toBeVisible();

  await distributorRow.getByRole('button', { name: 'Manage outlets' }).click();
  await expect(page.getByRole('heading', { name: /Outlet assignments/ })).toBeVisible();
  await page.getByLabel('Active retailer/bar outlet').selectOption(outletId);
  await page.getByLabel('Territory code (optional)').fill('KA-BLR-NORTH');
  await page.getByLabel('Assignment reason / note').fill('Approved supply coverage for north Bengaluru');
  await page.getByRole('button', { name: 'Assign outlet' }).click();
  const assignmentRow = page.getByRole('row').filter({ hasText: 'Central Retail Outlet' });
  await expect(assignmentRow.getByText('ACTIVE', { exact: true })).toBeVisible();
  expect(assignmentRequests[0]).toMatchObject({
    distributorOrganisationId: distributorId,
    outletId,
    territoryCode: 'KA-BLR-NORTH',
    assignmentNote: 'Approved supply coverage for north Bengaluru',
  });

  await assignmentRow.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Territory code (optional)').fill('KA-BLR-CENTRAL');
  await page.getByLabel('Assignment reason / note').fill('Territory coverage updated by platform operations');
  await page.getByRole('button', { name: 'Save assignment' }).click();
  await expect(assignmentRow.getByText('KA-BLR-CENTRAL')).toBeVisible();
  expect(assignmentRequests).toHaveLength(2);

  await assignmentRow.getByRole('button', { name: 'Revoke' }).click();
  const revokeDialog = page.getByRole('dialog');
  await revokeDialog.getByLabel('Revocation reason').fill('Buyer relationship has ended');
  await revokeDialog.getByRole('button', { name: 'Confirm revocation' }).click();
  await expect(assignmentRow.getByText('REVOKED', { exact: true })).toBeVisible();
  expect(assignmentRequests[2]).toMatchObject({ reason: 'Buyer relationship has ended' });
});
