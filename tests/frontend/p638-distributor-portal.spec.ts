import { test, expect } from '@playwright/test';
const profile={userId:'00000000-0000-4000-8000-000000000101',email:'distributor.admin@demo.acp.local',displayName:'Distributor Admin',isPlatformAdmin:false,organisationId:'00000000-0000-4000-8000-000000000201',roleCode:'DISTRIBUTOR_ADMIN',sessionId:'00000000-0000-4000-8000-000000000301',permissions:['distributor:read','distributor:manage','trade:read','trade:manage']};
test('dedicated Distributor Portal edits profile and displays assigned outlets and orders',async({page})=>{
 let verificationStatus='VERIFIED';
 await page.addInitScript(()=>sessionStorage.setItem('acp_access_token','p638-distributor-token'));
 await page.route('**/api/health/live',r=>r.fulfill({json:{status:'live',service:'api'}}));
 await page.route('**/api/v1/auth/me',r=>r.fulfill({json:{data:profile}}));
 await page.route('**/api/v1/distributor-portal/profile',async r=>{if(r.request().method()==='PUT'){verificationStatus='PENDING';return r.fulfill({json:{data:{public_name:'Demo Distributor',verification_status:verificationStatus}}});}return r.fulfill({json:{data:{public_name:'Demo Distributor',verification_status:verificationStatus,territory:{region:'South'}}}});});
 await page.route('**/api/v1/distributor-portal/dashboard',r=>r.fulfill({json:{data:{verificationStatus:'VERIFIED',assignments:{total:2,active:2},relationships:{total:1,active:1},orders:{total:1,awaiting:1,dispatched:0}}}}));
 await page.route('**/api/v1/distributor-portal/outlets',r=>r.fulfill({json:{data:[{assignment_id:'a1',outlet_name:'Outlet One',buyer_name:'Retail One',territory_code:'BLR-01',assignment_status:'ACTIVE'}]}}));
 await page.route('**/api/v1/distributor-portal/orders',r=>r.fulfill({json:{data:[{id:'o1',order_number:'PO-01',buyer_name:'Retail One',status:'SUBMITTED',subtotal:100,created_at:'2026-11-16T08:00:00Z'}]}}));
 await page.route('**/api/v1/trade/orders/o1/status',r=>r.fulfill({json:{data:{id:'o1',status:'ACCEPTED'}}}));
 await page.goto('/');await expect(page.getByRole('button',{name:'Distributors'})).toBeVisible();await page.getByRole('button',{name:'Distributors'}).click();
 await expect(page.getByRole('heading',{name:'Distributor identity & verification'})).toBeVisible();
 await expect(page.getByText('Outlet One')).toBeVisible();await expect(page.getByText('PO-01')).toBeVisible();
 await page.getByLabel('Public distributor name').fill('Demo Distributor Updated');await page.getByRole('button',{name:'Save distributor profile'}).click();
 await expect(page.getByRole('status')).toContainText('Verification has returned to PENDING');
});
