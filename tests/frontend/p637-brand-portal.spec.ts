import { test, expect } from '@playwright/test';
const profile={userId:'00000000-0000-4000-8000-000000000101',email:'brand.admin@demo.acp.local',displayName:'Brand Admin',isPlatformAdmin:false,organisationId:'00000000-0000-4000-8000-000000000201',roleCode:'BRAND_ADMIN',sessionId:'00000000-0000-4000-8000-000000000301',permissions:['brand:read','brand:manage','brand:analytics:read']};
test('dedicated Brand Portal manages profile, assets, campaign targets and claims',async({page})=>{
 await page.addInitScript(()=>sessionStorage.setItem('acp_access_token','p637-brand-portal-token'));
 await page.route('**/api/health/live',r=>r.fulfill({json:{status:'live',service:'api'}}));
 await page.route('**/api/v1/auth/me',r=>r.fulfill({json:{data:profile}}));
 await page.route('**/api/v1/brand-portal/overview',r=>r.fulfill({json:{data:{profile:null,campaigns:[],claims:[],assetCount:0}}}));
 await page.route('**/api/v1/brand-portal/profile',async r=>r.request().method()==='PUT'?r.fulfill({json:{data:{brand_name:'Demo Brand',verification_status:'PENDING'}}}):r.fulfill({json:{data:{brand_name:'Demo Brand',verification_status:'PENDING'}}}));
 await page.route('**/api/v1/brand-portal/campaigns',r=>r.fulfill({json:{data:[{id:'c1',name:'Retail Launch',objective:'Launch campaign',status:'DRAFT',target_outlets:1,claims:0}]}}));
 await page.route('**/api/v1/brand-portal/claims',r=>r.fulfill({json:{data:[]}}));
 await page.route('**/api/v1/brand-portal/assets',r=>r.fulfill({json:{data:[]}}));
 await page.route('**/api/v1/brand-portal/eligible-outlets',r=>r.fulfill({json:{data:[{outlet_id:'o1',outlet_name:'Outlet One',buyer_name:'Retail One',district:'Bengaluru'}]}}));
 let created=false;await page.route('**/api/v1/brand-portal/campaigns',async r=>{if(r.request().method()==='POST'){created=true;await r.fulfill({status:201,json:{data:{id:'c2',status:'DRAFT'}}});}else await r.fulfill({json:{data:[{id:'c1',name:'Retail Launch',objective:'Launch campaign',status:'DRAFT',target_outlets:1,claims:0}]}});});
 await page.goto('/');await expect(page.getByRole('button',{name:'Brands'})).toBeVisible();await page.getByRole('button',{name:'Brands'}).click();
 await expect(page.getByRole('heading',{name:'Brand identity'})).toBeVisible();await expect(page.getByRole('heading',{name:'Brand asset library'})).toBeVisible();await expect(page.getByRole('heading',{name:'Campaign planning'})).toBeVisible();
 await page.getByRole('button',{name:'Load eligible outlets'}).click();await expect(page.getByText('Outlet One')).toBeVisible();
 await page.getByLabel('Brand name').fill('Demo Brand');await page.getByRole('button',{name:'Save brand profile'}).click();
 await page.getByLabel('Campaign name').fill('Retail Launch 2');await page.getByLabel('Objective').fill('New outlet campaign');await page.getByLabel('Target Outlet One').check();await page.getByRole('button',{name:/Create draft campaign/}).click();await expect.poll(()=>created).toBeTruthy();
});
