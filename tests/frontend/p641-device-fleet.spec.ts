import { test, expect } from '@playwright/test';
const profile={userId:'00000000-0000-4000-8000-000000000101',email:'fleet.admin@demo.acp.local',displayName:'Fleet Admin',isPlatformAdmin:false,organisationId:'00000000-0000-4000-8000-000000000201',roleCode:'RETAIL_OWNER',sessionId:'00000000-0000-4000-8000-000000000301',permissions:['device:read','device:manage','device:fleet:read','device:fleet:manage']};
test('P641 fleet workspace shows trusted device inventory and safe command boundary',async({page})=>{
 await page.addInitScript(()=>sessionStorage.setItem('acp_access_token','p641-fleet-token'));
 await page.route('**/api/health/live',r=>r.fulfill({json:{status:'live'}}));
 await page.route('**/api/v1/auth/me',r=>r.fulfill({json:{data:profile}}));
 await page.route('**/api/v1/devices/fleet',r=>r.fulfill({json:{data:[{id:'dev-1',device_name:'Front Counter',platform:'BROWSER',status:'TRUSTED',key_fingerprint:'sha256:0123456789abcdef0123456789abcdef',assigned_outlet_id:'out-1',outlet_name:'Main Outlet',last_attested_at:'2026-11-16T08:00:00Z',last_seen_at:'2026-11-16T08:10:00Z',health_status:'HEALTHY',queue_depth:0}]}}));
 await page.goto('/');await expect(page.getByText('Authenticated')).toBeVisible();await page.getByRole('button',{name:/Offline & Devices/i}).click();
 await expect(page.getByText('POS device fleet')).toBeVisible();await expect(page.getByText('Front Counter',{exact:true})).toBeVisible();await expect(page.getByText(/No remote wipe, payment, sale, inventory, financial posting/i)).toBeVisible();
});

test('P641 platform administrator can manage devices within an explicitly selected tenant scope',async({page})=>{
 const platformProfile={...profile,isPlatformAdmin:true,organisationId:null,roleCode:'PLATFORM_ADMIN',permissions:['device:fleet:read','device:fleet:manage']};
 const organisationId='00000000-0000-4000-8000-000000000201';
 const outletId='00000000-0000-4000-8000-000000000202';
 const deviceId='00000000-0000-4000-8000-000000000203';
 const newDeviceId='00000000-0000-4000-8000-000000000204';
 let registered=false, newDeviceTrusted=false, bound=false, revoked=false;
 const actions:string[]=[];
 await page.addInitScript(()=>sessionStorage.setItem('acp_access_token','p641-platform-token'));
 await page.route('**/api/health/live',r=>r.fulfill({json:{status:'live'}}));
 await page.route('**/api/v1/auth/me',r=>r.fulfill({json:{data:platformProfile}}));
 await page.route('**/api/v1/devices/platform/fleet',r=>r.fulfill({json:{data:[
  {id:deviceId,organisation_id:organisationId,organisation_name:'Demo Retail Org',device_name:'Tenant Register',platform:'BROWSER',status:revoked?'REVOKED':'TRUSTED',key_fingerprint:'sha256:fedcba9876543210fedcba9876543210',assigned_outlet_id:bound?outletId:null,outlet_name:bound?'Main Outlet':null,last_attested_at:null,last_seen_at:null,health_status:'UNKNOWN',queue_depth:0},
  ...(registered?[{id:newDeviceId,organisation_id:organisationId,organisation_name:'Demo Retail Org',device_name:'New Tenant Device',platform:'BROWSER',status:newDeviceTrusted?'TRUSTED':'PENDING',key_fingerprint:'sha256:abcdef0123456789abcdef0123456789',assigned_outlet_id:null,outlet_name:null,last_attested_at:null,last_seen_at:null,health_status:'UNKNOWN',queue_depth:0}]:[])
 ]}}));
 await page.route('**/api/v1/devices/platform/organisations',r=>r.fulfill({json:{data:[{id:organisationId,display_name:'Demo Retail Org',status:'ACTIVE'}]}}));
 await page.route('**/api/v1/devices/platform/organisations/**',async route=>{
  const url=new URL(route.request().url()),path=url.pathname,method=route.request().method();
  if(path.endsWith('/outlets')&&method==='GET')return route.fulfill({json:{data:[{id:outletId,name:'Main Outlet',status:'ACTIVE'}]}});
  if(path.endsWith('/bindings')&&method==='GET')return route.fulfill({json:{data:[]}});
  if(path.endsWith('/audit')&&method==='GET')return route.fulfill({json:{data:[]}});
  if(path.endsWith('/commands')&&method==='GET')return route.fulfill({json:{data:[]}});
  if(path.endsWith('/commands')&&method==='POST'){actions.push(`${method} ${path}`);return route.fulfill({status:201,json:{data:{id:'cmd-1',command_type:'FORCE_SYNC',status:'PENDING'}}});}
  if(path.endsWith('/bind-outlet')){bound=method==='POST';actions.push(`${method} ${path}`);return route.fulfill({status:201,json:{data:{id:'binding-1',binding_status:bound?'ACTIVE':'RELEASED'}}});}
  if(path.endsWith('/challenge'))return route.fulfill({status:201,json:{data:{challengeId:'00000000-0000-4000-8000-000000000205',nonce:'12345678901234567890123456789012',expiresAt:'2026-12-09T20:00:00Z',algorithm:'RSA-SHA256'}}});
  if(path.endsWith('/attest')){newDeviceTrusted=true;actions.push(`${method} ${path}`);return route.fulfill({json:{data:{id:newDeviceId,status:'TRUSTED'}}});}
  if(path.endsWith('/revoke')){revoked=true;actions.push(`${method} ${path}`);return route.fulfill({json:{data:{id:deviceId,status:'REVOKED'}}});}
  if(path===`/api/v1/devices/platform/organisations/${organisationId}`&&method==='POST'){registered=true;actions.push(`${method} ${path}`);return route.fulfill({status:201,json:{data:{id:newDeviceId,status:'PENDING'}}});}
  return route.fulfill({status:404,json:{error:{code:'NOT_MOCKED'}}});
 });
 await page.goto('/');await expect(page.getByText('Authenticated')).toBeVisible();await page.getByRole('button',{name:/Offline & Devices/i}).click();
 await expect(page.getByRole('heading',{name:'Platform device fleet oversight'})).toBeVisible();
 await expect(page.getByText('Tenant Register',{exact:true})).toBeVisible();
 await expect(page.getByText('Demo Retail Org')).toBeVisible();
 await expect(page.getByRole('heading',{name:'Append-only device audit'})).toBeVisible();
 await page.getByRole('button',{name:'Register device'}).click();
 await page.getByLabel('Tenant organisation').selectOption(organisationId);
 await page.getByLabel('Device name').fill('New Tenant Device');
 await page.getByLabel('SPKI PEM public key').fill(`-----BEGIN PUBLIC KEY-----\n${'A'.repeat(100)}\n-----END PUBLIC KEY-----`);
 await page.getByRole('button',{name:'Register pending device'}).click();
 await expect(page.getByText(/Device key registered as pending/)).toBeVisible();
 await page.getByRole('button',{name:'Verify key'}).click();
 await expect(page.getByText('12345678901234567890123456789012')).toBeVisible();
 await page.getByLabel('Device signature (base64)').fill('ABCDEFGHIJKLMNOPQRSTUVWXYZ123456');
 await page.getByRole('button',{name:'Verify device signature'}).click();
 await expect(page.getByText(/Device proof verified/)).toBeVisible();
 await page.getByRole('button',{name:'Tenant Register'}).click();
 await page.getByRole('button',{name:'Queue command'}).click();
 await page.getByLabel('Command reason').fill('Platform scheduled device recovery');
 await page.getByRole('button',{name:'Queue command'}).last().click();
 await expect(page.getByText(/Command queued/)).toBeVisible();
 await page.getByRole('button',{name:'Bind to outlet'}).click();
 await page.getByLabel('Outlet').selectOption(outletId);
 await page.getByLabel('Binding reason').fill('Platform device assignment review');
 await page.getByRole('button',{name:'Bind device'}).click();
 await expect(page.getByText(/Trusted device bound to the outlet/)).toBeVisible();
 await page.getByRole('button',{name:'Unbind'}).click();
 await page.getByLabel('Unbinding reason').fill('Platform assignment correction');
 await page.getByRole('button',{name:'Release binding'}).click();
 await expect(page.getByText(/Outlet binding released/)).toBeVisible();
 await page.getByRole('button',{name:'Revoke'}).click();
 await page.getByLabel('Revocation reason').fill('Platform device retired safely');
 await page.getByRole('button',{name:'Revoke device'}).click();
 await expect(page.getByText(/Device revoked/)).toBeVisible();
 expect(actions).toEqual([
  `POST /api/v1/devices/platform/organisations/${organisationId}`,
  `POST /api/v1/devices/platform/organisations/${organisationId}/devices/${newDeviceId}/attest`,
  `POST /api/v1/devices/platform/organisations/${organisationId}/devices/${deviceId}/commands`,
  `POST /api/v1/devices/platform/organisations/${organisationId}/devices/${deviceId}/bind-outlet`,
  `DELETE /api/v1/devices/platform/organisations/${organisationId}/devices/${deviceId}/bind-outlet`,
  `POST /api/v1/devices/platform/organisations/${organisationId}/devices/${deviceId}/revoke`
 ]);
});
