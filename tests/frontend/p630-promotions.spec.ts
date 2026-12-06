import { expect, test } from '@playwright/test';

const profile = {
  userId: '00000000-0000-4000-8000-000000000101',
  email: 'manager@demo.acp.local',
  displayName: 'P630 Catalogue Manager',
  isPlatformAdmin: false,
  organisationId: '00000000-0000-4000-8000-000000000201',
  roleCode: 'RETAIL_MANAGER',
  sessionId: '00000000-0000-4000-8000-000000000301',
  permissions: ['catalogue:read', 'catalogue:manage']
};

test('catalogue manager can open Promotions and create a draft with a schedule', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('acp_access_token', 'p630-promotions-token'));
  await page.route('**/api/health/live', route => route.fulfill({ json: { status: 'live', service: 'api' } }));
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: { data: profile } }));
  let created = false;
  await page.route('**/api/v1/catalogue/promotions', async route => {
    if (route.request().method() === 'POST') {
      created = true;
      await route.fulfill({ status: 201, json: { data: { id:'00000000-0000-4000-8000-000000000401', code:'P630SAVE', name:'P630 Test Offer', status:'DRAFT' } } });
      return;
    }
    await route.fulfill({ json: { data: created ? [{ id:'00000000-0000-4000-8000-000000000401', code:'P630SAVE', name:'P630 Test Offer', status:'DRAFT', discount_type:'PERCENT', discount_value:'1000', channel:'ALL', starts_at:'2026-11-16T11:00:00Z', ends_at:'2026-11-30T23:59:00Z' }] : [] } });
  });
  await page.goto('/');
  await expect(page.getByText('Authenticated')).toBeVisible();
  await page.getByRole('button', { name:'Promotions' }).click();
  await expect(page.getByRole('heading', { name:'Promotions & discount governance' })).toBeVisible();
  await page.getByPlaceholder('Promotion code').fill('P630SAVE');
  await page.getByPlaceholder('Promotion name').fill('P630 Test Offer');
  await page.getByLabel('Starts at').locator('input').fill('2026-11-16T11:00');
  await page.getByLabel('Ends at').locator('input').fill('2026-11-30T23:59');
  await page.getByRole('button', { name:'Save draft' }).click();
  await expect(page.getByRole('status')).toContainText('Promotion saved as draft');
  await expect(page.getByText('P630SAVE')).toBeVisible();
});
