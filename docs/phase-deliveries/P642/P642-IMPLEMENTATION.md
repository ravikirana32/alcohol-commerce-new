# P642 Implementation — Integrated Product E2E Closure and Release-Candidate Evidence

- Version: `0.642.0-dev`
- Baseline: P513–P641 cumulative `0.641.0-dev`
- Type: final planned product phase / integrated acceptance and release-evidence foundation

## Delivered

1. Added an 18-scenario integrated acceptance matrix covering tenant onboarding, tenant/outlet RBAC, catalogue/tax/promotions, retail checkout/refunds, bar tabs/KOT, inventory, distributor, brand, CRM/loyalty, offline sync, device fleet, payments, AP/GL/period close, regulatory, SaaS lifecycle, restore/rollback and independent pilot acceptance.
2. Added a machine-readable release-candidate evidence record that remains `HOLD`, explicitly preserves all P585 blockers and leaves live payments, outbound dispatch, offline alcohol financial posting and AI disabled.
3. Added a static verifier for version consistency, acceptance matrix integrity, root/docs gap-register parity, release gate preservation and test/document presence.
4. Added an API-side evidence-contract test and a Playwright authenticated application-shell smoke test. These are test sources; they are not represented as executed runtime evidence.
5. Added test plan and evidence runbook describing the required live environment, actor matrix, evidence retention and sign-off rules.
6. Preserved all P513–P641 implementation and unresolved gaps. No production feature status is upgraded based solely on source presence.

## Schema and financial safety

No new database migration is introduced. Latest ordered migration remains `302_p641_device_fleet_security.sql`. This phase does not enable offline alcohol financial posting, payment capture, outbound provider dispatch, consumer alcohol purchase or AI.

## Evidence boundary

P642 provides a consolidated test contract and release-candidate evidence register. It does not complete the underlying runtime journeys. All 18 integrated scenarios remain `NOT_RUN`; P585 mandatory release gates remain 13/13 `NOT_RUN`; production decision remains `NO_GO`.
