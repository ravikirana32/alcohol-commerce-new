import { expect, test } from '@playwright/test';

const profile = {
  userId: '00000000-0000-4000-8000-000000000101', email: 'finance.owner@demo.acp.local',
  displayName: 'P634 Finance Owner', isPlatformAdmin: false,
  organisationId: '00000000-0000-4000-8000-000000000201', roleCode: 'RETAIL_OWNER',
  sessionId: '00000000-0000-4000-8000-000000000301',
  permissions: ['finance:read', 'finance:view', 'finance:manage', 'finance:period:close']
};
const period = { id: '00000000-0000-4000-8000-000000000501', period_name: 'November 2026', starts_on: '2026-11-01', ends_on: '2026-11-30', status: 'OPEN' };
const closeRequest = { id: '00000000-0000-4000-8000-000000000601', period_id: period.id, period_name: period.period_name, status: 'PENDING', reason: 'Close checks passed; independent reviewer approval required', requested_by: profile.userId, created_at: '2026-11-16T09:00:00Z' };

test('period close checks create a pending request and a second reviewer approves it', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('acp_access_token', 'p634-finance-token'));
  await page.route('**/api/health/live', route => route.fulfill({ json: { status: 'live', service: 'api' } }));
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: { data: profile } }));
  let request: typeof closeRequest | null = null;
  let closed = false;
  await page.route('**/api/v1/finance/accounts', route => route.fulfill({ json: { data: [] } }));
  await page.route('**/api/v1/finance/periods', route => route.fulfill({ json: { data: [{ ...period, status: closed ? 'CLOSED' : 'OPEN' }] } }));
  await page.route('**/api/v1/finance/period-close/waivers', route => route.fulfill({ json: { data: [] } }));
  await page.route('**/api/v1/finance/reconciliation/dashboard', route => route.fulfill({ json: { data: { runs: [] } } }));
  await page.route('**/api/v1/finance/period-close/requests', route => route.fulfill({ json: { data: request ? [request] : [] } }));
  await page.route('**/api/v1/finance/reconciliation/exceptions/comparison-evidence**', route => route.fulfill({ json: { data: [], meta: { total: 0 } } }));
  await page.route(`**/api/v1/finance/periods/${period.id}/close-evidence`, route => route.fulfill({ json: { data: [] } }));
  await page.route(`**/api/v1/finance/periods/${period.id}/close`, async route => {
    request = closeRequest;
    await route.fulfill({ status: 202, json: { data: closeRequest, approvalRequired: true, periodClosed: false } });
  });
  await page.route(`**/api/v1/finance/period-close/requests/${closeRequest.id}/review`, async route => {
    closed = true;
    await route.fulfill({ json: { data: { ...closeRequest, status: 'APPROVED' }, period: { ...period, status: 'CLOSED' }, periodClosed: true } });
  });

  await page.goto('/');
  await expect(page.getByText('Authenticated')).toBeVisible();
  await page.getByRole('button', { name: 'Finance & Accounting' }).click();
  await expect(page.getByRole('heading', { name: 'Period-close control centre' })).toBeVisible();
  await page.getByRole('button', { name: 'Run close checks and request approval' }).click();
  await expect(page.getByRole('status')).toContainText('Independent reviewer approval is now required');
  await expect(page.getByRole('heading', { name: 'Period close approval queue' })).toBeVisible();
  await expect(page.getByText('PENDING')).toBeVisible();
  await page.getByRole('textbox', { name: 'Period close review reason' }).fill('Independent finance reviewer approves after checking close evidence.');
  await page.getByRole('button', { name: 'Approve close' }).click();
  await expect(page.getByRole('status')).toContainText('Period closed by independent reviewer');
});
