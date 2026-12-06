# P641 Delivery Report — POS Device Security, Fleet Operations and Remote Management

- Version: `0.641.0-dev`
- Baseline: P513–P640 cumulative `0.640.0-dev`
- Changes: organisation-scoped device fleet inventory; trusted-device outlet binding; database-enforced composite tenant/outlet references; bounded allow-listed remote operational command queue; expiry and acknowledgement lifecycle; append-only audit; enrollment/attestation/revocation audit integration; fleet UI.
- Migration: `302_p641_device_fleet_security.sql`.
- API tests authored: route boundary and Supertest Express unauthenticated-boundary tests.
- Browser tests authored: Playwright fleet workspace test.

## Verification

- P641 static verifier: 15/15 passed.
- Historical P600–P640 verifier scripts: 44/44 passed.
- Feature matrix regression: 24/24 passed.
- TypeScript syntax transpilation: 371 files, 0 diagnostics.
- Migration static verification: 302 ordered SQL migrations passed.
- Release gate policy verifier passed; it does not clear P585 production gates.
- ZIP integrity and manifest hash checks are recorded in `P641-ZIP-VERIFICATION.txt`.

## Not executed / not passed

- Vitest: unavailable (`vitest: not found`, exit 127).
- API typecheck and build: blocked by missing dependencies/type packages (including Node, Express/PG and Vitest declarations in the environment); exit 2.
- Playwright: runner reports `unknown command 'test'`; browser E2E not run.
- PostgreSQL: `psql` unavailable; migration 302 was not applied to a live database.
- Device-native command polling, signed acknowledgement, secure local storage, key lifecycle, remote session invalidation, MDM and outlet fleet UAT remain open.

## Safety boundary

Commands are allow-listed to FORCE_SYNC, CONFIG_REFRESH and LOCK_SESSION, require a reason and expire within 1–1440 minutes. API queueing returns `QUEUED_NOT_CONFIRMED`; the current acknowledgement endpoint is an authenticated administrative acknowledgement, not proof of device execution. No remote wipe, arbitrary shell, payment, sale, inventory or GL command is exposed. No offline alcohol financial posting is enabled.

All earlier open gaps are retained. P641 adds DEV-641-01 through DEV-641-13. P585 production gates remain 13/13 `NOT_RUN`; production remains NO-GO.
