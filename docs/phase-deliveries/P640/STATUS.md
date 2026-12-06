# P640 Status — Offline-first Retail/Bar Sync and Recovery

- Version: `0.640.0-dev`
- Baseline: P513–P639 cumulative `0.639.0-dev`
- Source implementation: delivered
- Changes: 32 added, 20 modified, 0 deleted (52 changed files)
- Cumulative manifest: 2,491 files

## Implemented
- Durable IndexedDB v2 offline outbox with atomic per-device sequence allocation, bounded ordered batch claims, expired-lease recovery, retry counters and explicit acknowledgement/conflict/review states.
- Sync replay identity bound to organisation, outlet, device and payload hash.
- Durable conflict evidence for event-ID and sequence reuse.
- Device sync cursors track highest contiguous and highest observed sequence; sequence gaps remain visible until repaired.
- Read-only sync health UI displays recent batches, sequence cursors/gaps and unresolved conflicts.
- Migration 301, API policy tests, route boundary tests, Express/Supertest HTTP boundary tests and Playwright browser test source.

## Static verification
- P640 verifier: 18/18 passed.
- Historical P600–P639 verifier scripts: 43/43 passed.
- P624 cumulative matrix/regression verifier: 24/24 passed.
- TypeScript syntax transpilation: 367 files, 0 diagnostics.
- Migration static scan: 301 ordered migrations passed.
- ZIP integrity and manifest hash checks: 2 archives passed; 2,543 manifest-listed file hashes matched.

## Runtime verification not completed
- Vitest: exit 127, `vitest` not installed.
- API/web typecheck: blocked by missing runtime/type dependencies (including Express, React and Node type packages); this is not a successful semantic typecheck.
- API/web build: blocked by the same missing dependencies; no successful build is claimed.
- Playwright: runner returned `unknown command 'test'`; browser E2E not executed.
- PostgreSQL: `psql` unavailable; migration 301 and authenticated DB integration/concurrency tests not executed.
- No real browser IndexedDB crash/restart, storage quota, multi-device network fault or retail/bar UAT was run.

## Safety
- Offline sync intake does not post sales, inventory, payments, settlement or GL.
- Conflicts are not auto-resolved.
- Offline alcohol financial and inventory posting remain disabled pending separate Legal, Finance and Security approval.
- P585 release gates remain 13/13 `NOT_RUN`; production remains NO-GO.

See `MASTER-OPEN-GAPS-REGISTER.md` for OFF-640-01 through OFF-640-13 and all carried-forward gaps.
