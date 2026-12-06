# P631 Delivery Report

P631 `0.631.0-dev` is delivered on top of P630 `0.630.0-dev`. The phase adds inventory milli-unit primitives, deterministic FEFO allocation, batch quantity precision validation, FIFO aggregate-cent allocation, movement-linked cost event replay evidence, migration 293 and the operational COGS evidence endpoint. The endpoint is not a GL posting.

## Verification
- P631 static verifier: 12/12.
- Historical P600–P631 scripts: 35 passed.
- P624 matrix regression: 24/24.
- TypeScript syntax: 331 files, 0 diagnostics.
- SQL migration static verification: 293 ordered files passed.
- ZIP integrity and SHA-256: both archives verified.

## Not run / blocked
Vitest unavailable (`vitest: not found`); PostgreSQL migration and integration tests not run; Playwright not run; semantic TypeScript build blocked by absent node type declarations and workspace dependencies. No runtime or business acceptance is claimed.

## Release posture
INV-001..INV-004 remain PARTIAL_FLOW. All 13 P585 release gates remain NOT_RUN. Production remains NO-GO.
