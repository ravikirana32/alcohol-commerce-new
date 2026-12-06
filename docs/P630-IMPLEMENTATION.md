# P630 — Shared Catalogue, Recipes, Pricing and Promotions

**Version:** `0.630.0-dev`  
**Baseline:** P513–P629 cumulative `0.629.0-dev`  
**Status:** Implemented with static verification; runtime acceptance remains open.

## Scope delivered

1. Added tenant-scoped promotion rule storage and audit event history in migration `292_p630_catalogue_promotions.sql`.
2. Added promotion create/list/status APIs with organisation scoping, permission checks, outlet/product/category ownership validation, case-insensitive code uniqueness and reason-required status transitions.
3. Added preview-only promotion calculation for product/category eligibility, channel, schedule, weekday, minimum eligible subtotal, fixed/percentage discounts, maximum discount and redemption caps. Weekday schedules use a validated IANA timezone (default `Asia/Kolkata`) rather than the server machine timezone.
4. Calculations use integer minor units. Percentage values are basis points (1000 = 10%); fixed values and all totals are minor units.
5. Added a dedicated Promotions workspace with draft creation, listing, activation, pause and archive actions.
6. Added future-effective outlet price scheduling. The existing open-ended price row is locked and closed at the scheduled start; a new effective-dated row is inserted. A conflicting later schedule is rejected.
7. Added unit-test source for promotion arithmetic and eligibility/failure rules, unauthenticated API boundary tests, a mocked browser create-draft workflow test and P630 static verifier.

## Deliberate boundaries

- Promotion preview does not redeem a code, increment redemption counters, change a checkout total, reserve stock or post tax/GL entries.
- Promotions are not yet automatically applied by retail/bar checkout. This is intentionally carried to integrated checkout and payment phases after runtime acceptance.
- Per-customer limits, customer segments, stacking/priority rules, usage reservation under concurrency, tax treatment, refunds/reversals and settlement/GL integration remain open.
- Existing recipes, modifiers, bottle/peg price channels and catalogue flows are retained; this phase does not claim full recipe costing or ingredient COGS completion.
- No live payment capture, provider dispatch, consumer sales or legal alcohol-sale capability is enabled.

## Migration

`apps/api/src/db/292_p630_catalogue_promotions.sql` creates `catalogue_promotions` and `catalogue_promotion_events` with tenant ownership, schedule, channel, discount, eligibility and redemption-cap constraints. No applied migration was edited.

## Files

- `apps/api/src/routes/promotions.ts`
- `apps/api/src/services/promotionEngine.ts`
- `apps/api/src/services/promotionEngine.test.ts`
- `apps/api/test/p630PromotionsRouteBoundary.test.ts`
- `tests/frontend/p630-promotions.spec.ts`
- `apps/api/src/db/292_p630_catalogue_promotions.sql`
- `apps/web/src/components/PromotionsWorkspace.tsx`
- `scripts/verify-p630-catalogue-promotions.mjs`

## Acceptance still required

Clean PostgreSQL install and P629→P630 upgrade; migration rerun/checksum; promotion API authentication/tenant-isolation; schedule boundary and timezone tests; concurrent price schedule creation; browser CRUD and responsive/accessibility; semantic TypeScript typecheck and production build; checkout integration, tax and GL acceptance; business owner approval.
