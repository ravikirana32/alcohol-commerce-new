# P641 Status — POS Device Security, Fleet Operations and Remote Management

- Version: `0.641.0-dev`
- Baseline: P513–P640 cumulative `0.640.0-dev`
- Status: source implementation delivered; runtime acceptance incomplete.
- Implemented: organisation-scoped device fleet inventory; trusted-device-only outlet binding; active binding uniqueness; allow-listed FORCE_SYNC, CONFIG_REFRESH and LOCK_SESSION command queue; bounded command expiry; command status acknowledgement endpoint; append-only device audit; fleet UI.
- Safety: no remote wipe, payment, sale, inventory or financial posting commands. Command queue response explicitly states `QUEUED_NOT_CONFIRMED`.
- Migration: `302_p641_device_fleet_security.sql`.
- Tests authored: API route boundary and Playwright browser tests.
- Static verifier: `scripts/verify-p641-device-fleet.mjs`.
- Outstanding: device-native authenticated command polling/acknowledgement, device credential lifecycle, secure local storage, key rotation/recovery, remote session invalidation, MDM integration, PostgreSQL/API/browser runtime, semantic build and fleet UAT.
- Production: NO-GO; P585 release gates remain 13/13 NOT_RUN.
