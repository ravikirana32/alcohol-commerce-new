# P640 Test Plan

- API policy tests: sequence gaps, gap closure, tenant/outlet/device replay binding and no automatic conflict resolution.
- API route boundary tests: auth/org scope, conflict persistence, cursor tracking and financial-posting disabled guard.
- Browser E2E source: sync health, visible sequence gaps and conflict evidence.
- Static verifier: migration, route, queue, policy, UI and gap-register invariants.

## Required runtime acceptance not yet completed
- Apply migration 301 on clean PostgreSQL and P639 upgrade.
- Run authenticated API tests with concurrent devices and duplicate/reordered batches.
- Run browser IndexedDB upgrade/quota/crash/restart tests and real network fault injection.
- Run semantic typecheck, production build, Playwright and outlet UAT.
