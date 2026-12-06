import { expect, test } from '@playwright/test';
const profile = { userId:'00000000-0000-4000-8000-000000000101',email:'tax.owner@demo.acp.local',displayName:'Tax Owner',isPlatformAdmin:false,organisationId:'00000000-0000-4000-8000-000000000201',roleCode:'RETAIL_OWNER',sessionId:'00000000-0000-4000-8000-000000000301',permissions:['tax:read','tax:invoice-evidence:create','tax:invoice-evidence:read'] };
test('tax workspace exposes invoice evidence registration and warns it is not legal certification', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('acp_access_token','p635-tax-token'));
  await page.route('**/api/health/live', route => route.fulfill({json:{status:'live',service:'api'}}));
  await page.route('**/api/v1/auth/me', route => route.fulfill({json:{data:profile}}));
  await page.route('**/api/v1/tax/rule-packs', route => route.fulfill({json:{data:[]}}));
  await page.route('**/api/v1/tax/attempts', route => route.fulfill({json:{data:[]}}));
  await page.goto('/');
  await expect(page.getByText('Authenticated')).toBeVisible();
  await page.getByRole('button',{name:'Tax & Pricing'}).click();
  await expect(page.getByRole('heading',{name:'Tax invoice evidence register'})).toBeVisible();
  await expect(page.getByText(/does not certify the statutory invoice format/i)).toBeVisible();
  await expect(page.getByRole('button',{name:'Register immutable invoice evidence'})).toBeVisible();
});
