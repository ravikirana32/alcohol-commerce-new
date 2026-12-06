import { test, expect } from '@playwright/test';

const profile = {
  userId: '00000000-0000-4000-8000-000000000101',
  email: 'p642.acceptance@demo.acp.local',
  displayName: 'P642 Acceptance Operator',
  isPlatformAdmin: true,
  organisationId: '00000000-0000-4000-8000-000000000201',
  roleCode: 'PLATFORM_ADMIN',
  sessionId: '00000000-0000-4000-8000-000000000301',
  permissions: ['platform:tenant:read', 'device:fleet:read', 'finance:read', 'inventory:read']
};

test.describe('P642 integrated application shell smoke', () => {
  test('authenticated shell loads and keeps sensitive capabilities behind existing controls', async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('acp_access_token', 'p642-acceptance-token'));
    await page.route('**/api/v1/**', (route) => route.fulfill({ json: { data: [], meta: { page: 1, pageSize: 20, total: 0 } } }));
    await page.route('**/api/v1/auth/me', (route) => route.fulfill({ json: { data: profile } }));
    await page.route('**/api/health/live', (route) => route.fulfill({ json: { status: 'live' } }));

    await page.goto('/');
    await expect(page.getByText('Authenticated')).toBeVisible();
    await expect(page.locator('body')).not.toContainText(/production ready/i);

    // Static shell smoke only. Domain workflow acceptance requires the live API/DB journeys
    // enumerated in reports/P642-INTEGRATED-ACCEPTANCE-MATRIX.json.
    await expect(page.locator('body')).not.toContainText(/payment capture enabled/i);
  });
});
