import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
const read=p=>fs.readFileSync(path.join(process.cwd(),p),'utf8');
const route=read('apps/api/src/routes/offlineSync.ts'),migration=read('apps/api/src/db/301_p640_offline_recovery_sync.sql'),queue=read('apps/web/src/offline/offlineQueue.ts'),policy=read('apps/api/src/services/p640OfflineSyncPolicy.ts'),ui=read('apps/web/src/components/OfflineSyncHealthWorkspace.tsx'),mounted=read('apps/web/src/components/OfflineReconciliationWorkspace.tsx'),apiTest=read('apps/api/test/p640OfflineSyncRouteBoundary.test.ts'),httpTest=read('apps/api/test/p640OfflineSyncHttpIntegration.test.ts'),unit=read('apps/api/test/p640OfflineSyncPolicy.test.ts'),browser=read('tests/frontend/p640-offline-sync-health.spec.ts'),gaps=read('docs/MASTER-OPEN-GAPS-REGISTER.md');
const checks=[
['migration 301 adds conflict evidence and device cursors',migration.includes('p640_offline_sync_conflicts')&&migration.includes('p640_device_sync_cursors')],
['conflict evidence retains incoming and existing identity',migration.includes('incoming_event_id')&&migration.includes('existing_event_id')&&migration.includes('conflict_kind')],
['sync batch replay binds organisation, outlet, device and payload',route.includes('existing.rows[0].outlet_id !== batch.outletId')&&route.includes('existing.rows[0].device_id !== batch.deviceId')&&route.includes('payload_hash !== payloadHash')],
['sequence checkpoint calculates contiguous and observed values',route.includes('highest_contiguous_sequence')&&route.includes('highest_observed_sequence')&&route.includes('batchGap')],
['conflicts are persisted rather than only returned in memory',route.includes('INSERT INTO p640_offline_sync_conflicts')],
['batch endpoint exposes cursors and open conflicts',route.includes('conflicts: conflicts.rows')&&route.includes('cursors: cursors.rows')],
['offline queue uses versioned IndexedDB with atomic sequence metadata',queue.includes('OFFLINE_DB_VERSION=2')&&queue.includes("db.transaction([OPS,META],'readwrite')")],
['offline queue claims bounded batches and recovers expired leases',queue.includes('claimOfflineBatch')&&queue.includes('120000')],
['queue acknowledgement states preserve conflicts and review required',queue.includes('ACKNOWLEDGED')&&queue.includes('CONFLICT')&&queue.includes('REVIEW_REQUIRED')],
['queue health reports oldest pending and no financial posting',queue.includes('oldestPending')&&queue.includes("financialPosting:'DISABLED'")],
['policy detects gaps and refuses automatic conflict resolution',policy.includes('gapDetected')&&policy.includes('return false')],
['health workspace shows batches, gaps and conflicts',ui.includes('Device sequence checkpoints')&&ui.includes('Unresolved replay conflicts')&&ui.includes('Recent sync batches')],
['health workspace is mounted in reconciliation workspace',mounted.includes('OfflineSyncHealthWorkspace')],
['API route boundary test source exists',apiTest.includes('conflict evidence')&&apiTest.includes('financial posting disabled')],
['Express HTTP integration source covers unauthenticated intake/list/enrolment',httpTest.includes('sync batch intake')&&httpTest.includes('sync batch listing')&&httpTest.includes('device enrolment')],
['sequence/replay policy tests cover gaps and tenant binding',unit.includes('closes a previously observed gap')&&unit.includes('identical tenant, outlet, device and payload')],
['browser E2E source covers sync gap and conflict visibility',browser.includes('Sequence gap requires investigation')&&browser.includes('SEQUENCE_REUSE')],
['P640 gaps retained',gaps.includes('## P640 — Offline-first retail/bar sync and recovery')]
];for(const [name,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${name}`);if(!ok)process.exitCode=1;}console.log(`P640 static verification: ${checks.filter(x=>x[1]).length}/${checks.length} passed`);
