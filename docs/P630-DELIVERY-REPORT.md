# P630 Delivery Report

**Release:** `0.630.0-dev`  
**Baseline:** P513–P629 cumulative `0.629.0-dev`  
**Phase:** Shared Catalogue, Recipes, Pricing and Promotions

P630 adds tenant-scoped promotion rule management, audited lifecycle changes, timezone-aware preview-only discount evaluation, a dedicated Promotions workspace, and future-effective outlet/channel price scheduling with locking and overlap conflict handling. Migration 292 is additive; no previous migration was edited. The shared feature matrix now contains 55 requirements.

Verification: P630 static verifier 14/14; direct promotion-engine Node smoke 6/6; P624 matrix regression 24/24; historical P600–P629 verifiers 30 passed/0 failed; TypeScript syntax scan 328 files/0 diagnostics; SQL migration static scan 292 ordered files passed. P585 safety policy confirms 13 release gates with 0 passed and 13 unresolved.

Not verified: Vitest (not installed), PostgreSQL migration/runtime, authenticated API-to-DB E2E, concurrent database tests, Playwright browser E2E, semantic typecheck or production build (dependencies/type declarations unavailable), and business/tax/finance approval.

Promotion preview does not redeem codes, increment counters, alter checkout totals, reserve stock or post tax/GL. Retail/bar checkout integration is deliberately deferred. Live payment capture, offline alcohol financial posting and legally gated consumer flows remain disabled. Production remains NO-GO.

See [implementation](P630-IMPLEMENTATION.md), [test plan](P630-TEST-PLAN.md), [status](P630-STATUS.md), [gap register](GAP-REGISTER.md), and [future-fix roadmap](FUTURE-FIX-ROADMAP.md).


## Change-set detail

The phase change set contains 29 added and 21 modified files, with no deletions. Existing catalogue, recipes, modifiers, retail/bar POS and tenant-security work are retained.
