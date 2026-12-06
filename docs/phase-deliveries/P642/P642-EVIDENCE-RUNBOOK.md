# P642 Release-Candidate Evidence Runbook

1. Provision a clean, isolated PostgreSQL environment and a separate P641-upgrade database. Do not use production data.
2. Record source commit/archive SHA-256, Node/npm versions, OS, dependency lockfile digest, configuration profile and UTC timestamps. Redact secrets.
3. Install dependencies from the lockfile; run semantic typecheck and API/web production builds.
4. Execute clean-install and cumulative-upgrade migrations. Retain full logs, schema assertions, migration checksums and recovery outcome.
5. Create at least two tenants, multiple outlets, users with distinct roles, and trusted/untrusted/revoked devices. Use synthetic data only.
6. Run API tests and the 18 scenario journeys. Retain request/response correlation IDs, DB assertions, Playwright traces, screenshots and logs.
7. Execute concurrency, replay, network interruption, device restart, backup restore, failover and rollback drills.
8. Obtain independent security, privacy/DPO, legal/excise/GST, finance-controller, payment-provider, operations/support and pilot sign-offs as applicable.
9. Update each scenario status only with linked evidence and reviewer. Do not edit the P585 gate manifest to PASS without the required evidence and approvals.
10. Re-run release gates. Any missing, stale, failed or unreviewed critical evidence means HOLD/NO-GO.

## Safety

Never enable live payment capture, outbound provider dispatch, offline alcohol financial posting, consumer alcohol purchase/booking or AI as part of this runbook. Those require separate approved changes and explicit legal/security/finance release gates.
