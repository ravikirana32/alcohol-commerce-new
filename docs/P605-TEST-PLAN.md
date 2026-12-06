# P605 test plan

- Static verifier: `npm run verify:p605`.
- TypeScript syntax: `npm run check:syntax`.
- Ordered migration validation: `npm run verify:migrations`.
- Database acceptance required: fresh install and P604-to-P605 upgrade; verify append-only trigger.
- API acceptance required: finance:manage can run; finance:view can read; unrelated roles denied; cross-tenant run IDs return not found.
- Data fixtures required: no mapping, ambiguous mappings, invalid account, equal FIFO/GL, GL variance, quantity mismatch, unvalued units, open cost exceptions, non-INR layers, empty inventory.
- Verify no journal, stock balance, cost layer, or source posting is modified by run execution.
- Vitest/browser, concurrency, performance, and Finance/CA UAT have not been run as part of this static implementation.
