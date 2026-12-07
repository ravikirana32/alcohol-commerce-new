# P627 Delivery Report

P627 adds a dedicated platform administration workspace and backend tenant/subscription lifecycle controls on top of P626. Tenant provisioning defaults to PENDING, status transitions are reasoned and audited, non-ACTIVE tenant membership requests are blocked by authentication, plan catalogue supports limits/entitlements with transactional reason-required audit events, and subscription assignment is non-collecting. Platform routes require authentication, `platform:manage`, current platform-admin status and null organisation context.

No business feature is marked E2E complete. PLT-001 and PLT-002 remain PARTIAL_FLOW. Billing collection, renewals, metering, dunning, full entitlement enforcement, configured invitation delivery, authenticated invitation acceptance and support workflows remain open.

Run `npm run verify:p627`, `npm run check:syntax`, `npm run verify:migrations` and the runtime acceptance plan in `P627-TEST-PLAN.md` on a provisioned environment. Runtime test status is reported separately from static evidence.


**Original P627 evidence:** P627 11/11; P626 10/10; P624 24/24; all P600–P627 static phase verifiers passed; TypeScript syntax 320/0; migration static 290 passed. The original environment could not install dependencies offline.

## Archive delivery

- Cumulative archive: `Alcohol-Commerce-Platform-P513-P627-Cumulative-v0.627.0-dev.zip` (2,157 files; ZIP integrity verified).
- Changes archive: `Alcohol-Commerce-Platform-P627-Changes-v0.627.0-dev.zip` (34 files including change manifest; ZIP integrity verified).
- SHA-256 values are supplied in the adjacent `.zip.sha256` sidecars in the delivery folder.

## P643 Platform Admin follow-up

The admin UI now uses modal create/edit flows and structured tenant/plan tables. It adds tenant details, invitation and audit inspection, and the tenant-administrator invite/accept/revoke workflow. The role guide was expanded with specific browser/API acceptance cases and remains `NOT RUN` until exercised against a disposable database. See `P627-IMPLEMENTATION.md` and `P627-TEST-PLAN.md` for current behavior and remaining runtime gates.

**P643 verification:** Static verifier 15/15; P626 identity/RBAC verifier 10/10; focused platform API boundary tests 7/7; web production build passed; TypeScript syntax 380 files/0 diagnostics; static migrations 303 passed; Docker API/web healthy; anonymous route checks and authenticated read-only admin API smoke passed. Full API typecheck/build remains blocked by unrelated existing diagnostics. No authenticated mutation or full browser admin acceptance was performed.
