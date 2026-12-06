import { test, expect } from '@playwright/test';
const profile={userId:'00000000-0000-4000-8000-000000000101',email:'crm.admin@demo.acp.local',displayName:'CRM Admin',isPlatformAdmin:false,organisationId:'00000000-0000-4000-8000-000000000201',roleCode:'RETAIL_OWNER',sessionId:'00000000-0000-4000-8000-000000000301',permissions:['crm:read','crm:manage']};
test('CRM workspace creates customer and records consent withdrawal and privacy request',async({page})=>{
 await page.addInitScript(()=>sessionStorage.setItem('acp_access_token','p639-crm-token'));
 await page.route('**/api/health/live',r=>r.fulfill({json:{status:'live'}}));await page.route('**/api/v1/auth/me',r=>r.fulfill({json:{data:profile}}));
 let created=false;let consentGranted:boolean|null=null;let privacyCreated=false;
 await page.route('**/api/v1/crm/customers**',r=>{if(r.request().method()==='POST'){created=true;return r.fulfill({json:{data:{id:'c1',display_name:'Test Customer'}}});}return r.fulfill({json:{data:created?[{id:'c1',display_name:'Test Customer',phone_e164:'+919999999999',status:'ACTIVE',points_balance:20,consents:[{purpose:'MARKETING',granted:false,captured_at:'2026-11-16T08:00:00Z',revoked_at:'2026-11-16T08:00:00Z'}]}]:[]}});});
 await page.route('**/api/v1/crm/customers/c1/consents',r=>{consentGranted=r.request().postDataJSON().granted;return r.fulfill({json:{data:{purpose:'MARKETING',granted:consentGranted}}});});
 await page.route('**/api/v1/crm/privacy-requests',r=>{if(r.request().method()==='POST'){privacyCreated=true;return r.fulfill({status:202,json:{data:{id:'pr1',request_type:'ERASURE',status:'RECEIVED',created_at:'2026-11-16T08:00:00Z'}}});}return r.fulfill({json:{data:privacyCreated?[{id:'pr1',request_type:'ERASURE',status:'RECEIVED',customer_id:'c1',created_at:'2026-11-16T08:00:00Z'}]:[]}});});
 await page.goto('/');await page.getByRole('button',{name:'CRM & Loyalty'}).click();await expect(page.getByRole('heading',{name:'Customer directory'})).toBeVisible();
 await page.getByLabel('Display name').fill('Test Customer');await page.getByLabel('Phone').fill('+919999999999');await page.getByRole('button',{name:'Create / update customer'}).click();await expect(page.getByText('Test Customer')).toBeVisible();await page.getByRole('button',{name:'Select'}).click();
 await page.getByRole('button',{name:'Withdraw consent'}).click();expect(consentGranted).toBe(false);
 await page.locator('#privacy-kind').selectOption('ERASURE');await page.getByRole('button',{name:'Submit privacy request'}).click();expect(privacyCreated).toBe(true);await expect(page.getByText('No data was automatically erased.')).toBeVisible();
});
