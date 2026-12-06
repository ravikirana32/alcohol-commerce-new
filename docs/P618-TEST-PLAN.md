# P618 Test Plan

1. Run `npm run verify:p618`.
2. Validate source-derived fixtures for P603-P608:
   - comparable entity-specific finding identities;
   - aggregate/global findings with no stable identity;
   - same-version, cross-version and missing-version cases;
   - no approved cross-version pairs in every phase.
3. Run P617 criteria policy, P616 identity fixture, P615 evidence, P614 integration, P613 recheck and P612 evidence regression verifiers.
4. Run `npm run check:syntax` and `npm run verify:migrations`.
5. Runtime acceptance still required: PostgreSQL migration and API calls, authentication, RBAC, tenant isolation, persisted evidence retrieval, browser/UI, production build and Finance owner approval.

Expected safety property: P618 must never infer cross-version compatibility or resolve a finding automatically.
