import { expect, test } from '@playwright/test';
const profile={userId:'00000000-0000-4000-8000-000000000101',email:'ap.manager@demo.acp.local',displayName:'P632 AP Manager',isPlatformAdmin:false,organisationId:'00000000-0000-4000-8000-000000000201',roleCode:'RETAIL_MANAGER',sessionId:'00000000-0000-4000-8000-000000000301',permissions:['procurement:read','procurement:manage','procurement:approve']};
test('procurement workspace displays supplier payment and AP ageing workflows',async({page})=>{
 await page.addInitScript(()=>sessionStorage.setItem('acp_access_token','p632-payables-token'));
 const routes:Record<string,unknown>={'/procurement/suppliers':[],'/procurement/purchase-orders':[],'/procurement/goods-receipts':[],'/procurement/supplier-invoices':[],'/outlets':[],'/catalogue/products?status=ACTIVE':[],'/procurement/supplier-payments':[],'/procurement/accounts-payable/ageing':[{supplier_id:'s1',supplier_name:'Demo Supplier',current_amount:100,days_1_30:0,days_31_60:0,days_61_90:0,days_90_plus:0,disputed_amount:0,total_outstanding:100,open_invoice_count:1}]};
 await page.route('**/api/health/live',r=>r.fulfill({json:{status:'live',service:'api'}}));
 await page.route('**/api/v1/**',async route=>{const url=new URL(route.request().url());if(url.pathname==='/api/v1/auth/me'){await route.fulfill({json:{data:profile}});return;}const key=url.pathname.replace('/api/v1','')+url.search;await route.fulfill({json:{data:routes[key]??[]}});});
 await page.goto('/');await expect(page.getByText('Authenticated')).toBeVisible();await page.getByRole('button',{name:'Procurement'}).click();
 await expect(page.getByRole('heading',{name:'Accounts payable and supplier payments'})).toBeVisible();
 await expect(page.getByText('Demo Supplier')).toBeVisible();await expect(page.getByText('Supplier payment register')).toBeVisible();
});
