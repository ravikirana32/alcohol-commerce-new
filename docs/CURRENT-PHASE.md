# Current Phase

- Latest implementation follow-up: **P644 — Standalone Platform Admin workflows**
- Latest packaged phase: **P643 — Full Local Demo Dataset and Role-wise Test Pack**
- Version: `0.643.0-dev`
- Baseline: P513–P642 cumulative `0.642.0-dev`
- Status: P643 source implementation, startup/manual seed controls, scoped reset and 13 role guides delivered. P644 adds audited tenant access, enforced supported plan limits/entitlements, manual billing records and internal support cases. P644 PostgreSQL/browser runtime verification remains NOT_RUN.
- Seed: opt-in; `DEMO_SEED_ON_START=false` by default.
- Reset: registry-scoped, transactional and non-volume-destructive; demo users are disabled and sessions revoked.
- Test pack: 13 roles, each with role-specific test cases; all tests initially NOT RUN.
- Production: P585 gates 13/13 NOT_RUN; production NO-GO.
- Safety: live payments, outbound provider dispatch, offline alcohol financial posting, consumer alcohol purchase and AI remain disabled.
- Next: apply and test P644 on a disposable PostgreSQL database, complete Platform Admin browser acceptance, then continue P643 role-wise acceptance and move to the next role/page.
