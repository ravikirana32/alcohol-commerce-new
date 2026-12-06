# P640 Implementation — Offline-first Sync and Recovery

Version `0.640.0-dev`; baseline P513–P639 cumulative.

## Delivered
- Migration 301 adds durable offline sync conflict evidence, device sequence cursors and batch schema version/gap metadata.
- Offline sync replay identity now includes organisation, outlet, device and payload hash.
- Incoming ID/sequence reuse is retained in a dedicated conflict evidence table.
- Device checkpoints expose highest contiguous and highest observed sequence; gaps remain visible until missing events arrive.
- IndexedDB v2 outbox supports atomic per-device sequence allocation, ordered bounded claims, retry lease recovery, acknowledgements, conflicts and review-required outcomes.
- Offline sync health UI displays recent batches, device cursors, sequence gaps and unresolved conflicts.
- Financial posting remains disabled at sync intake.

## Safety boundaries
- No automatic conflict resolution.
- No offline alcohol payment capture, settlement, stock ledger or GL posting is introduced.
- Offline events remain review-required and subject to existing maker-checker/authoritative approval workflows.

## Changed source
`apps/api/src/db/301_p640_offline_recovery_sync.sql`; `apps/api/src/routes/offlineSync.ts`; `apps/api/src/services/p640OfflineSyncPolicy.ts`; `apps/web/src/offline/offlineQueue.ts`; `apps/web/src/components/OfflineSyncHealthWorkspace.tsx`; `apps/web/src/components/OfflineReconciliationWorkspace.tsx`.
