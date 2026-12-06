# P614 Test Plan

- Run `node scripts/verify-p614-reconciliation-comparison.mjs`.
- Run `node scripts/check-typescript-syntax.mjs`.
- Run `python3 scripts/verify-migrations.py`.
- Runtime follow-up: compare every finding fixture across P603–P608; verify duplicate keys are AMBIGUOUS, missing identity is NON_COMPARABLE, tenant crossing returns not found, older candidate rejected, and no source rows are mutated.
- Browser and Finance UAT remain required.
