import { expect, test, type Page } from '@playwright/test';

const buyerId = '00000000-0000-4000-8000-000000000401';
const supplierId = '00000000-0000-4000-8000-000000000402';
const secondSupplierId = '00000000-0000-4000-8000-000000000403';
const relationshipId = '00000000-0000-4000-8000-000000000404';
const productId = '00000000-0000-4000-8000-000000000405';
const catalogueItemId = '00000000-0000-4000-8000-000000000406';

async function signInAs(page: Page, user: Record<string, unknown>) {
  await page.addInitScript(() => sessionStorage.setItem('acp_access_token', 'trade-portal-token'));
  await page.route('**/api/health/live', route => route.fulfill({ json: { status: 'live' } }));
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: { data: user } }));
}

test('buyer requests a supplier relationship and submits an order through its active catalogue', async ({ page }) => {
  const relationships: Array<Record<string, unknown>> = [{
    id: relationshipId,
    supplier_organisation_id: supplierId,
    buyer_organisation_id: buyerId,
    supplier_name: 'Approved Distributor',
    buyer_name: 'Demo Retail',
    status: 'ACTIVE',
    requested_at: '2026-12-01T10:00:00Z',
    decided_at: '2026-12-02T10:00:00Z',
  }];
  const orders: Array<Record<string, unknown>> = [];
  const fulfilmentEvidence: Array<Record<string, unknown>> = [];
  await signInAs(page, {
    userId: '00000000-0000-4000-8000-000000000411',
    email: 'retail.owner@demo.acp.local',
    displayName: 'Retail Owner',
    isPlatformAdmin: false,
    organisationId: buyerId,
    roleCode: 'RETAIL_OWNER',
    permissions: ['trade:read', 'trade:manage'],
  });
  await page.route('**/api/v1/trade/relationships', async route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { data: relationships } });
    const body = route.request().postDataJSON() as { supplierOrganisationId: string };
    const row = {
      id: '00000000-0000-4000-8000-000000000412',
      supplier_organisation_id: body.supplierOrganisationId,
      buyer_organisation_id: buyerId,
      supplier_name: 'Second Approved Supplier',
      buyer_name: 'Demo Retail',
      status: 'PENDING',
      requested_at: new Date().toISOString(),
      decided_at: null,
    };
    relationships.push(row);
    return route.fulfill({ status: 201, json: { data: row } });
  });
  await page.route('**/api/v1/trade/partners', route => route.fulfill({
    json: { data: [
      { organisation_id: supplierId, display_name: 'Approved Distributor', organisation_type: 'DISTRIBUTOR', public_name: 'Approved Distributor', contact_email: null, gstin: null },
      { organisation_id: secondSupplierId, display_name: 'Second Approved Supplier', organisation_type: 'BRAND', public_name: 'Second Approved Supplier', contact_email: null, gstin: null },
    ] },
  }));
  await page.route('**/api/v1/trade/orders', async route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { data: orders } });
    const body = route.request().postDataJSON() as { orderNumber: string; supplierOrganisationId: string };
    const row = {
      id: '00000000-0000-4000-8000-000000000413',
      order_number: body.orderNumber,
      supplier_organisation_id: body.supplierOrganisationId,
      buyer_organisation_id: buyerId,
      supplier_name: 'Approved Distributor',
      buyer_name: 'Demo Retail',
      status: 'SUBMITTED',
      subtotal: 125,
    };
    orders.push(row);
    return route.fulfill({ status: 201, json: { data: row } });
  });
  await page.route('**/api/v1/trade/orders/*/fulfilment-evidence', async route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { data: fulfilmentEvidence } });
    const body = route.request().postDataJSON() as { eventType: string; referenceNumber?: string; notes?: string };
    const row = {
      id: '00000000-0000-4000-8000-000000000414',
      event_type: body.eventType,
      reference_number: body.referenceNumber ?? null,
      quantity_received: null,
      notes: body.notes ?? null,
      evidence_uri: null,
      created_at: new Date().toISOString(),
    };
    fulfilmentEvidence.push(row);
    return route.fulfill({ status: 201, json: { data: row } });
  });
  await page.route('**/api/v1/trade/catalogue**', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/v1/trade/catalogue/own') return route.fulfill({ json: { data: [] } });
    return route.fulfill({ json: { data: [{
      catalogue_item_id: catalogueItemId,
      product_id: productId,
      trade_sku: 'TRADE-WATER-01',
      trade_price: 12.5,
      minimum_order_quantity: 10,
      sku: 'WATER-01',
      name: 'Spring Water',
    }] } });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Trade Partners', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Trade relationships' })).toBeVisible();
  await page.getByLabel('Approved supplier').selectOption(secondSupplierId);
  await page.getByRole('button', { name: 'Request relationship' }).click();
  await expect(page.getByText('Trade relationship request submitted to the supplier.')).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Second Approved Supplier' }).getByText('PENDING')).toBeVisible();

  await page.getByLabel('Active supplier relationship').selectOption(supplierId);
  await page.getByRole('button', { name: 'Load catalogue' }).click();
  await expect(page.getByText('Spring Water')).toBeVisible();
  await page.getByLabel('Quantity Spring Water').fill('10');
  await page.getByRole('button', { name: 'Submit purchase order' }).click();
  await expect(page.getByText(/Purchase order submitted/)).toBeVisible();
  const orderRow = page.getByRole('row').filter({ hasText: 'PO-' });
  await expect(orderRow.getByText('SUBMITTED')).toBeVisible();
  await orderRow.getByRole('button', { name: 'Evidence' }).click();
  await page.getByLabel('Event type').selectOption('RECEIPT_EXCEPTION');
  await page.getByLabel('Reference number (optional)').fill('RECEIPT-EXCEPTION-01');
  await page.getByLabel('Notes (optional)').fill('Delivery quantity requires reconciliation');
  await page.getByRole('button', { name: 'Record evidence' }).click();
  await expect(page.getByText('Fulfilment evidence recorded.')).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'RECEIPT EXCEPTION' }).getByText('RECEIPT-EXCEPTION-01')).toBeVisible();
});

test('distributor administrator submits a profile and decides buyer requests while unapproved listings stay blocked', async ({ page }) => {
  const relationships: Array<Record<string, unknown>> = [{
    id: relationshipId,
    supplier_organisation_id: supplierId,
    buyer_organisation_id: buyerId,
    supplier_name: 'Demo Distributor',
    buyer_name: 'Demo Retail',
    status: 'PENDING',
    requested_at: '2026-12-01T10:00:00Z',
    decided_at: null,
  }];
  let partnerProfile: Record<string, unknown> | null = null;
  await signInAs(page, {
    userId: '00000000-0000-4000-8000-000000000421',
    email: 'distributor.admin@demo.acp.local',
    displayName: 'Distributor Admin',
    isPlatformAdmin: false,
    organisationId: supplierId,
    roleCode: 'DISTRIBUTOR_ADMIN',
    permissions: ['trade:read', 'trade:manage'],
  });
  await page.route('**/api/v1/trade/relationships', async route => route.fulfill({ json: { data: relationships } }));
  await page.route('**/api/v1/trade/relationships/*/decision', async route => {
    relationships[0].status = (route.request().postDataJSON() as { decision: string }).decision;
    relationships[0].decided_at = new Date().toISOString();
    return route.fulfill({ json: { data: relationships[0] } });
  });
  await page.route('**/api/v1/trade/profile', async route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { data: partnerProfile } });
    const body = route.request().postDataJSON() as Record<string, unknown>;
    partnerProfile = {
      partner_type: body.partnerType,
      public_name: body.publicName,
      gstin: body.gstin ?? null,
      contact_email: body.contactEmail ?? null,
      contact_phone: body.contactPhone ?? null,
      status: 'SUBMITTED',
    };
    return route.fulfill({ status: 201, json: { data: partnerProfile } });
  });
  await page.route('**/api/v1/trade/catalogue/own', route => route.fulfill({ json: { data: [] } }));
  await page.route('**/api/v1/trade/products/own', route => route.fulfill({ json: { data: [{
    product_id: productId, sku: 'DIST-01', name: 'Distributor Product', pack_size_ml: 750, product_type: 'SPIRIT',
  }] } }));
  await page.route('**/api/v1/trade/orders', route => route.fulfill({ json: { data: [] } }));

  await page.goto('/');
  await page.getByRole('button', { name: 'Trade Partners', exact: true }).click();
  await page.getByLabel('Public partner name').fill('Demo Distributor');
  await page.getByLabel('GSTIN (optional)').fill('29ABCDE1234F1Z5');
  await page.getByRole('button', { name: 'Submit trade partner profile' }).click();
  await expect(page.getByText('Trade partner profile submitted.')).toBeVisible();
  await expect(page.getByText('SUBMITTED', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Publish listing' })).toBeDisabled();

  const pendingRelationship = page.getByRole('row').filter({ hasText: 'Demo Retail' });
  await pendingRelationship.getByRole('button', { name: 'Approve' }).click();
  await expect(pendingRelationship.getByText('ACTIVE', { exact: true })).toBeVisible();
});

test('brand analyst can inspect trade profile but cannot edit or publish listings', async ({ page }) => {
  await signInAs(page, {
    userId: '00000000-0000-4000-8000-000000000431',
    email: 'brand.analyst@demo.acp.local',
    displayName: 'Brand Analyst',
    isPlatformAdmin: false,
    organisationId: supplierId,
    roleCode: 'BRAND_ANALYST',
    permissions: ['trade:read'],
  });
  await page.route('**/api/v1/trade/relationships', route => route.fulfill({ json: { data: [] } }));
  await page.route('**/api/v1/trade/orders', route => route.fulfill({ json: { data: [] } }));
  await page.route('**/api/v1/trade/profile', route => route.fulfill({ json: { data: {
    partner_type: 'BRAND',
    public_name: 'Demo Brand',
    gstin: null,
    contact_email: null,
    contact_phone: null,
    status: 'APPROVED',
  } } }));
  await page.route('**/api/v1/trade/catalogue/own', route => route.fulfill({ json: { data: [] } }));

  await page.goto('/');
  await page.getByRole('button', { name: 'Trade Partners', exact: true }).click();
  await expect(page.getByText('Read-only profile status.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Submit profile for review' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Supplier catalogue' })).toHaveCount(0);
});

test('sales representative checks in and out of an assigned outlet without trade read access', async ({ page }) => {
  const visits: Array<Record<string, unknown>> = [];
  let tradeReadRequests = 0;
  await signInAs(page, {
    userId: '00000000-0000-4000-8000-000000000441',
    email: 'sales.rep@demo.acp.local',
    displayName: 'Sales Representative',
    isPlatformAdmin: false,
    organisationId: supplierId,
    roleCode: 'SALES_REP',
    permissions: ['trade:visit', 'distribution:visit'],
  });
  await page.route('**/api/v1/trade/visit-outlets', route => route.fulfill({ json: { data: [{
    outlet_id: buyerId,
    outlet_name: 'Demo Retail Outlet',
    organisation_name: 'Demo Retail',
  }] } }));
  await page.route('**/api/v1/trade/visits', async route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { data: visits } });
    const body = route.request().postDataJSON() as { outletId: string; notes?: string };
    const visit = {
      id: '00000000-0000-4000-8000-000000000442',
      outlet_id: body.outletId,
      outlet_name: 'Demo Retail Outlet',
      visit_status: 'PLANNED',
      notes: body.notes ?? null,
      check_in_at: new Date().toISOString(),
      check_out_at: null,
    };
    visits.push(visit);
    return route.fulfill({ status: 201, json: { data: visit } });
  });
  await page.route('**/api/v1/trade/visits/*/checkout', async route => {
    visits[0].check_out_at = new Date().toISOString();
    visits[0].visit_status = 'COMPLETED';
    return route.fulfill({ json: { data: visits[0] } });
  });
  await page.route('**/api/v1/trade/relationships', route => {
    tradeReadRequests += 1;
    return route.fulfill({ status: 403, json: { error: { code: 'PERMISSION_REQUIRED' } } });
  });
  await page.route('**/api/v1/trade/orders', route => {
    tradeReadRequests += 1;
    return route.fulfill({ status: 403, json: { error: { code: 'PERMISSION_REQUIRED' } } });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Trade Partners', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Field visits' })).toBeVisible();
  await page.getByLabel('Assigned outlet').selectOption(buyerId);
  await page.getByLabel('Visit notes (optional)').fill('Verified outlet display and delivery schedule');
  await page.getByRole('button', { name: 'Check in' }).click();
  const visitRow = page.getByRole('row').filter({ hasText: 'Demo Retail Outlet' });
  await expect(visitRow.getByText('IN PROGRESS')).toBeVisible();
  await visitRow.getByRole('button', { name: 'Check out' }).click();
  await expect(visitRow.getByText('COMPLETED')).toBeVisible();
  expect(tradeReadRequests).toBe(0);
});
