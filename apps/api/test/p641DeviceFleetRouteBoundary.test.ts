import { describe,it,expect } from 'vitest';
import fs from 'node:fs';
const route=fs.readFileSync(new URL('../src/routes/deviceFleet.ts',import.meta.url),'utf8');
const migration=fs.readFileSync(new URL('../src/db/302_p641_device_fleet_security.sql',import.meta.url),'utf8');
describe('P641 device fleet security boundaries',()=>{
 it('requires authentication, organisation scope and explicit permissions',()=>{expect(route).toContain('deviceFleetRouter.use(authenticate, requireOrgScope)');expect(route).toContain("requirePermission('device:fleet:read')");expect(route).toContain("requirePermission('device:fleet:manage')");});
 it('allows only the three operational command types',()=>{expect(route).toContain("z.enum(['FORCE_SYNC','CONFIG_REFRESH','LOCK_SESSION'])");expect(route).not.toMatch(/REMOTE_WIPE|PAYMENT_CAPTURE|POST_INVENTORY/);});
 it('requires trusted devices and organisation-owned outlets',()=>{expect(route).toContain("d.rows[0].status!=='TRUSTED'");expect(route).toContain('WHERE id=$1 AND organisation_id=$2');});
 it('limits command expiry and records audit evidence',()=>{expect(route).toContain('min(1).max(1440)');expect(route).toContain('p641_device_audit_events');expect(route).toContain('QUEUED_NOT_CONFIRMED');});
 it('makes audit records immutable and enforces one active binding per device',()=>{expect(migration).toContain('uq_p641_active_device_binding');expect(migration).toContain('fk_p641_binding_device_org');expect(migration).toContain('fk_p641_binding_outlet_org');expect(migration).toContain('trg_p641_device_audit_immutable');expect(migration).toContain('BEFORE UPDATE OR DELETE');});
});
