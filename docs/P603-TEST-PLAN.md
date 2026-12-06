# P603 Test Plan

- Balanced posted journal is clean.
- One-paisa debit/credit mismatch is an exception.
- Draft journal in the period is an exception.
- Posted journal with no lines is an exception.
- Inactive and non-postable account activity are exceptions.
- Empty date range produces a clean zero-count run.
- Invalid/reversed date range returns 400.
- Cross-organisation run history/detail access is denied/not found.
- finance:view cannot execute a run; finance:manage can.
- Run evidence UPDATE/DELETE is rejected by PostgreSQL trigger.
- Large-volume period scan meets agreed performance target.
- Finance owner confirms draft/void and date boundary semantics.
