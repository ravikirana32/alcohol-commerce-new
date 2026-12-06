import { expect, test } from '@playwright/test';

const platformProfile = {
  userId: '00000000-0000-4000-8000-000000000001',
  email: 'platform.admin@demo.acp.local',
  displayName: 'P598 Platform Admin',
  isPlatformAdmin: true,
  organisationId: null,
  roleCode: null,
  sessionId: '00000000-0000-4000-8000-000000000002',
  permissions: ['platform:manage']
};

const cashierProfile = {
  userId: '00000000-0000-4000-8000-000000000011',
  email: 'cashier@demo.acp.local',
  displayName: 'P598 Cashier',
  isPlatformAdmin: false,
  organisationId: '00000000-0000-4000-8000-000000000021',
  roleCode: 'CASHIER',
  sessionId: '00000000-0000-4000-8000-000000000022',
  permissions: ['retail:read', 'retail:sell']
};

test('expired stored session is cleared and the login screen is restored', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('acp_access_token', 'expired-p598-token'));
  await page.route('**/api/health/live', route => route.fulfill({ json: { status: 'live', service: 'api' } }));
  await page.route('**/api/v1/auth/me', route => route.fulfill({ status: 401, json: { error: { code: 'SESSION_EXPIRED' } } }));

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('acp_access_token'))).toBeNull();
});

test('cashier navigation exposes permitted retail work but not privileged workspaces', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('acp_access_token', 'p598-cashier-token'));
  await page.route('**/api/health/live', route => route.fulfill({ json: { status: 'live', service: 'api' } }));
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: { data: cashierProfile } }));
  await page.route('**/api/v1/outlets', route => route.fulfill({ json: { data: [] } }));

  await page.goto('/');
  await expect(page.getByText('Authenticated')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retail POS' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Finance & Accounting' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Organisation & Team' })).toHaveCount(0);
});

test('platform administrator can authenticate and sign out cleanly', async ({ page }) => {
  await page.route('**/api/health/live', route => route.fulfill({ json: { status: 'live', service: 'api' } }));
  await page.route('**/api/v1/auth/login', route => route.fulfill({ json: { data: {
    accessToken: 'p598-platform-token', tokenType: 'Bearer', user: {
      userId: platformProfile.userId, email: platformProfile.email,
      displayName: platformProfile.displayName, isPlatformAdmin: true,
      organisationId: null, roleCode: null
    }
  } } }));
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: { data: platformProfile } }));
  await page.route('**/api/v1/auth/logout', route => route.fulfill({ status: 204, body: '' }));

  await page.goto('/');
  await page.getByLabel('Email address').fill(platformProfile.email);
  await page.getByLabel('Password').fill('p598-local-test-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Business overview' })).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('acp_access_token'))).toBeNull();
});
