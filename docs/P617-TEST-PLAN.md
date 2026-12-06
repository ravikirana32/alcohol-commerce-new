# P617 Test Plan

Run `node scripts/verify-p617-criteria-version-policy.mjs`.

Checks: equal versions retain identity comparison; different/missing/blank versions are non-comparable; all source findings are returned as non-comparable on version mismatch; equal-version results carry the criteria version.

Also run P616 comparator fixtures, TypeScript syntax validation and ordered migration validation. PostgreSQL runtime, authenticated API integration, browser, Finance UAT, semantic typecheck and production build require separate execution.
