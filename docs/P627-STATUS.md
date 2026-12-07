# P627 Status

**Version:** `0.627.0-dev`  
**Phase:** Platform Super Admin and SaaS tenant lifecycle  
**Status:** PARTIAL — tenant lifecycle APIs, plan catalogue, audit events, tenant-admin onboarding and modal-based Super Admin UI are implemented; authenticated runtime acceptance remains open.

- P627/P643 static verifier: 15/15 passed; P626 IAM verifier: 10/10 passed; focused platform route tests: 7/7 passed.
- Web production build passed. TypeScript syntax check: 380 files, zero diagnostics. Static migration check: 303 ordered migrations passed.
- API TypeScript build remains blocked by pre-existing errors in migration/authenticate test code and unrelated bar checkout, finance, offline sync, procurement and promotions routes.
- Docker API/web containers are healthy and API readiness is confirmed. Anonymous route-boundary checks and authenticated read-only admin API smoke passed; no tenant/plan mutation or full browser E2E was run.
- P585 production gates: all remain `NOT_RUN`; production remains NO-GO.

See `P627-IMPLEMENTATION.md`, `P627-TEST-PLAN.md` and `P627-DELIVERY-REPORT.md`.

**Archive integrity:** cumulative and changes-only ZIP archives both passed `unzip -t`; SHA-256 sidecars generated. Cumulative archive contains 2,157 files; changes archive contains 34 files.

## P643 Platform Admin follow-up

The Platform Admin page has modal create/edit forms, responsive tenant and plan tables, tenant member/invitation/audit details, and one-time/revocable tenant administrator invitations with a password-confirming acceptance page. See the P643 follow-up in `P627-IMPLEMENTATION.md`. At that checkpoint, support, billing and entitlement enforcement remained gaps; P644 now implements standalone/manual workflows for those areas, while authenticated database/browser acceptance and production gates remain open.

## P644 standalone controls

The Platform Admin workspace now includes audited tenant member and outlet access management, server-enforced supported plan limits/portal entitlements, manual subscription lifecycle and billing-evidence workflows, and internal support cases without impersonation. See `P627-IMPLEMENTATION.md` and `P644-TEST-PLAN.md`.

Static/syntax checks, focused API tests and the web build passed in this change. The new PostgreSQL migration has not been applied in this environment, and authenticated database/browser mutation acceptance remains NOT RUN. Provider billing, email delivery, tax, settlement, metering, automatic dunning/suspension and tenant impersonation remain intentionally unavailable.
