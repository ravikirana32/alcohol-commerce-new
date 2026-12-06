# P641 Test Plan

1. Apply migration 302 to clean PostgreSQL and upgrade from P640; verify FKs, indexes, trigger and partial unique index.
2. Authenticate as two organisations; prove fleet list, binding, commands and acknowledgement never cross organisation boundaries.
3. Attempt binding with pending/revoked device, foreign outlet and duplicate active binding.
4. Queue each allow-listed command; reject unsupported command names, short reasons and expiry outside 1–1440 minutes.
5. Verify expired commands cannot be acknowledged; duplicate acknowledgement returns conflict.
6. Verify append-only audit trigger rejects update/delete.
7. Browser test fleet navigation, device list, binding form and queued-not-confirmed messaging.
8. Complete device-side polling, command signature/nonce, secure storage and session lock integration before production.

Static test sources do not substitute for the live database, authenticated API and browser execution above.
