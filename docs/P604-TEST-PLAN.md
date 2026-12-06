# P604 Test Plan

- Exact gross/fee/net mapping is clean.
- Missing mapping, missing source posting, missing journal and draft journal each create exceptions.
- One-paisa differences in gross, fee and net are detected.
- Zero-fee settlement with no fee account mapping is permitted; positive fee without fee mapping is flagged.
- Multiple batches in one period are counted once each.
- Date boundaries include payout date, falling back to batch created date when payout date is null.
- Cross-organisation runs and run details are inaccessible.
- finance:view can list runs but cannot start; finance:manage can start.
- Evidence UPDATE/DELETE is rejected by PostgreSQL trigger.
- Test partial/exception/refund/dispute cases and currencies before extending scope.
- Finance owner confirms source-posting source_id and mapping account semantics.
