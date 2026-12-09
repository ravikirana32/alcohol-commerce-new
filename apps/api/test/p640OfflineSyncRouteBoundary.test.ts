import {describe,it,expect} from 'vitest';
import fs from 'node:fs';
const route=fs.readFileSync(new URL('../src/routes/offlineSync.ts',import.meta.url),'utf8');
const migration=fs.readFileSync(new URL('../src/db/301_p640_offline_recovery_sync.sql',import.meta.url),'utf8');
describe('P640 offline sync boundary source',()=>{
 it('keeps auth, organisation scope and explicit permissions',()=>{expect(route).toContain('authenticate, requireOrgScope');expect(route).toContain("requirePermission('offline:sync')");});
 it('binds replay identity to organisation, outlet, device and payload',()=>{expect(route).toContain('existing.rows[0].outlet_id !== batch.outletId');expect(route).toContain('existing.rows[0].device_id !== batch.deviceId');});
 it('persists immutable conflict evidence and exposes open conflicts',()=>{expect(route).toContain('p640_offline_sync_conflicts');expect(migration).toContain('resolution_status');});
 it('tracks contiguous and observed sequence checkpoints',()=>{expect(route).toContain('highest_contiguous_sequence');expect(route).toContain('gapDetected');});
 it('replays the persisted batch acknowledgement instead of uninitialized request variables',()=>{const replay=route.indexOf('if (existing.rowCount)');const replayEnd=route.indexOf("await client.query(`INSERT INTO offline_sync_batches",replay);const block=route.slice(replay,replayEnd);expect(block).toContain('existing.rows[0].acknowledged_through_sequence');expect(block).toContain('existing.rows[0].gap_detected');expect(block).not.toContain('batchGap');expect(block).not.toContain('maxObserved');});
 it('keeps financial posting disabled for intake and replay',()=>{expect(route).toContain("financialPosting: 'DISABLED'");});
});
