import { expect, test } from '@playwright/test';

const organisationId = '00000000-0000-4000-8000-000000000201';
const profile = {
  userId: '00000000-0000-4000-8000-000000000101',
  email: 'platform.admin@demo.acp.local',
  displayName: 'Platform Admin',
  isPlatformAdmin: true,
  organisationId: null,
  roleCode: 'PLATFORM_ADMIN',
  sessionId: '00000000-0000-4000-8000-000000000301',
  permissions: [
    'offline:read', 'offline:review', 'offline:manage', 'offline:sync',
    'offline:posting-intents:read', 'offline:authoritative-read',
    'offline:posting-approval-read', 'offline:ledger-read', 'offline:recovery-read',
  ],
};

test('Platform Admin selects a tenant before loading reconciliation records', async ({ page }) => {
  const scopedRequests: string[] = [];
  await page.addInitScript(() => sessionStorage.setItem('acp_access_token', 'offline-platform-token'));
  await page.route('**/api/health/live', route => route.fulfill({ json: { status: 'live' } }));
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: { data: profile } }));
  await page.route('**/api/v1/offline/**', async route => {
    const url = route.request().url();
    if (url.includes('/offline/organisations')) return route.fulfill({
      json: { data: [{ id: organisationId, name: 'Demo Retail', organisation_type: 'RETAILER', status: 'ACTIVE' }] },
    });
    scopedRequests.push(url);
    if (url.includes('/offline/reconciliation/events')) return route.fulfill({ json: { data: [] } });
    if (url.includes('/offline/posting-intents')) return route.fulfill({ json: { data: [] } });
    if (url.includes('/offline/authoritative-checks')) return route.fulfill({ json: { data: [] } });
    if (url.includes('/offline/posting-approvals')) return route.fulfill({ json: { data: [] } });
    if (url.includes('/offline/posting-executions')) return route.fulfill({ json: { data: [] } });
    if (url.includes('/offline/sync-batches')) return route.fulfill({ json: { data: [], conflicts: [], cursors: [] } });
    if (url.includes('/offline/recovery/cases')) return route.fulfill({ json: { data: [] } });
    return route.fulfill({ json: { data: [] } });
  });

  await page.goto('/');
  await page.getByRole('button', { name: /Offline Reconciliation/i }).click();
  await expect(page.getByLabel('Tenant organisation')).toBeVisible();
  await expect.poll(() => scopedRequests.length).toBe(0);

  await page.getByLabel('Tenant organisation').selectOption(organisationId);
  await expect(page.getByText('Offline sync health & recovery')).toBeVisible();
  await expect.poll(() => scopedRequests.length).toBeGreaterThan(0);
  expect(scopedRequests.every(url => new URL(url).searchParams.get('organisationId') === organisationId)).toBe(true);
});

test('review, validation, independent checks and posting remain staged', async ({ page }) => {
  const platformProfile = { ...profile, isPlatformAdmin: true, organisationId: null, roleCode: 'PLATFORM_ADMIN' };
  platformProfile.permissions = [
    'offline:read', 'offline:review', 'offline:validate', 'offline:authoritative-check',
    'offline:posting-approve', 'offline:ledger-post', 'offline:posting-intents:read',
    'offline:authoritative-read', 'offline:posting-approval-read', 'offline:ledger-read',
    'offline:recovery-read',
  ];
  let eventStatus = 'REVIEW_REQUIRED';
  let intent: Record<string, any> | null = null;
  let authoritativeCheck: Record<string, any> | null = null;
  let approval: Record<string, any> | null = null;
  let execution: Record<string, any> | null = null;
  const scopedRequests: string[] = [];
  const event = {
    id: 'event-row-001', batch_id: 'batch-001', outlet_id: 'outlet-001', device_id: 'device-001',
    event_id: 'event-001', sequence_no: 1, event_type: 'RETAIL_SALE', payload: { items: [], payments: [], totalMinor: 100 },
    status: eventStatus, received_at: '2026-12-01T10:00:00Z', submitted_by: 'submitter-001',
  };
  const intentId = 'intent-001';

  await page.addInitScript(() => sessionStorage.setItem('acp_access_token', 'offline-retail-token'));
  await page.route('**/api/health/live', route => route.fulfill({ json: { status: 'live' } }));
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: { data: platformProfile } }));
  await page.route('**/api/v1/offline/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    if (path.endsWith('/offline/organisations')) {
      return route.fulfill({ json: { data: [{ id: organisationId, name: 'Demo Retail', organisation_type: 'RETAILER', status: 'ACTIVE' }] } });
    }
    scopedRequests.push(request.url());
    if (path.endsWith('/offline/reconciliation/events') && request.method() === 'GET') {
      const data = url.searchParams.get('status') === eventStatus ? [{ ...event, status: eventStatus }] : [];
      return route.fulfill({ json: { data, pagination: { hasMore: false } } });
    }
    if (path.endsWith('/offline/reconciliation/events/event-row-001/decision')) {
      eventStatus = 'APPROVED_NO_POST';
      return route.fulfill({ json: { data: { id: event.id, status: eventStatus } } });
    }
    if (path.endsWith('/offline/reconciliation/events/event-row-001/validate')) {
      eventStatus = 'READY_FOR_POST';
      intent = { id: intentId, event_id: event.event_id, event_type: event.event_type, status: 'READY_FOR_POST', created_at: event.received_at, outcome: 'PASS', checks: [{ key: 'payload', passed: true, detail: 'Valid' }], notes: 'Payload and line evidence reviewed' };
      return route.fulfill({ json: { data: { outcome: 'PASS', status: eventStatus } } });
    }
    if (path.endsWith('/offline/posting-intents') && request.method() === 'GET') {
      return route.fulfill({ json: { data: intent ? [intent] : [], pagination: { hasMore: false } } });
    }
    if (path.endsWith('/offline/authoritative-checks') && request.method() === 'GET') {
      return route.fulfill({ json: { data: authoritativeCheck ? [authoritativeCheck] : [] } });
    }
    if (path.endsWith('/offline/posting-approvals') && request.method() === 'GET') {
      return route.fulfill({ json: { data: approval ? [approval] : [] } });
    }
    if (path.endsWith('/offline/posting-executions') && request.method() === 'GET') {
      return route.fulfill({ json: { data: execution ? [execution] : [] } });
    }
    if (path.endsWith(`/offline/posting-intents/${intentId}/authoritative-check`)) {
      authoritativeCheck = { id: 'check-001', posting_intent_id: intentId, outcome: 'PASS', checks: [], notes: 'Current outlet and stock checks passed', created_at: event.received_at, checked_by: 'checker-001' };
      return route.fulfill({ json: { data: { outcome: 'PASS', status: 'READY_FOR_POST' } } });
    }
    if (path.endsWith(`/offline/posting-intents/${intentId}/approval`)) {
      approval = { id: 'approval-001', posting_intent_id: intentId, outcome: 'APPROVE', reason: 'Independent approval evidence reviewed', created_at: event.received_at, approved_by: 'approver-001', status: 'AUTHORIZED_TO_POST' };
      intent = { ...intent!, status: 'AUTHORIZED_TO_POST' };
      return route.fulfill({ json: { data: { outcome: 'APPROVE', status: 'AUTHORIZED_TO_POST' } } });
    }
    if (path.endsWith(`/offline/posting-intents/${intentId}/post`)) {
      execution = { id: 'execution-001', posting_intent_id: intentId, outcome: 'POSTED', sale_id: 'sale-001', executed_at: event.received_at };
      intent = { ...intent!, status: 'POSTED' };
      return route.fulfill({ json: { data: { receipt_number: 'R-001' } } });
    }
    if (path.endsWith('/offline/sync-batches')) return route.fulfill({ json: { data: [], conflicts: [], cursors: [] } });
    if (path.endsWith('/offline/recovery/cases')) return route.fulfill({ json: { data: [] } });
    return route.fulfill({ json: { data: [] } });
  });

  await page.goto('/');
  await page.getByRole('button', { name: /Offline Reconciliation/i }).click();
  await page.getByLabel('Tenant organisation').selectOption(organisationId);
  await page.getByLabel('Review decision reason').fill('Review evidence before structural validation');
  await page.getByRole('button', { name: 'Approve for validation' }).click();
  await page.getByLabel('Queue status').selectOption('APPROVED_NO_POST');
  await expect(page.getByText('APPROVED_NO_POST')).toBeVisible();
  await page.getByLabel('Structural validation notes').fill('Payload and transaction evidence reviewed');
  await page.getByRole('button', { name: 'Validate event' }).click();

  await expect(page.getByRole('heading', { name: 'Posting governance & evidence' })).toBeVisible();
  await page.getByLabel('Live business-check notes').fill('Current outlet, licence and inventory verified');
  await page.getByRole('button', { name: 'Run authoritative checks' }).click();
  await page.getByLabel('Independent posting approval reason').fill('Independent review confirms posting controls');
  await page.getByRole('button', { name: 'Approve posting intent' }).click();
  await page.getByRole('button', { name: 'Post approved retail sale' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Confirm irreversible ledger posting' })).toBeVisible();
  await page.getByRole('button', { name: 'Confirm posting' }).click();
  await expect(page.getByRole('status')).toContainText('Receipt R-001');
  await expect(page.getByText(/Execution POSTED/)).toBeVisible();
  expect(scopedRequests.length).toBeGreaterThan(0);
  expect(scopedRequests.every(requestUrl => new URL(requestUrl).searchParams.get('organisationId') === organisationId)).toBe(true);
});
