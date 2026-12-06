import { test, expect } from '@playwright/test';
const profile={userId:'00000000-0000-4000-8000-000000000101',email:'fleet.admin@demo.acp.local',displayName:'Fleet Admin',isPlatformAdmin:false,organisationId:'00000000-0000-4000-8000-000000000201',roleCode:'RETAIL_OWNER',sessionId:'00000000-0000-4000-8000-000000000301',permissions:['device:read','device:manage','device:fleet:read','device:fleet:manage']};
test('P641 fleet workspace shows trusted device inventory and safe command boundary',async({page})=>{
 await page.addInitScript(()=>sessionStorage.setItem('acp_access_token','p641-fleet-token'));
 await page.route('**/api/health/live',r=>r.fulfill({json:{status:'live'}}));
 await page.route('**/api/v1/auth/me',r=>r.fulfill({json:{data:profile}}));
 await page.route('**/api/v1/devices/fleet',r=>r.fulfill({json:{data:[{id:'dev-1',device_name:'Front Counter',platform:'BROWSER',status:'TRUSTED',assigned_outlet_id:'out-1',outlet_name:'Main Outlet',last_attested_at:'2026-11-16T08:00:00Z',last_seen_at:'2026-11-16T08:10:00Z',health_status:'HEALTHY',queue_depth:0}]}}));
 await page.goto('/');await expect(page.getByText('Authenticated')).toBeVisible();await page.getByRole('button',{name:/Offline & Devices/i}).click();
 await expect(page.getByText('POS device fleet & remote operations')).toBeVisible();await expect(page.getByText('Front Counter · BROWSER')).toBeVisible();await expect(page.getByText(/No remote wipe, payment, sale, inventory or financial posting command/i)).toBeVisible();
});
