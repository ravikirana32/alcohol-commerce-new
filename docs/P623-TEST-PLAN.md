# P623 Test Plan

| Test | Expected result |
|---|---|
| Without P623 DB URL | Suite is skipped; no connection attempt |
| Unsafe/non-loopback URL or non-test database name | Test module fails closed before connecting |
| Required columns/indexes | P614/P619 schema and pagination indexes are present |
| Two-organisation fixture | List and count return only rows for the requested organisation |
| Pagination | Limit/offset apply with `compared_at DESC, id DESC` stable ordering |
| Fingerprint identity | Duplicate fingerprint conflicts within one organisation; same fingerprint in another organisation is accepted |
| Append-only trigger | UPDATE and DELETE are rejected |
| Fixture lifecycle | Every data test rolls back its transaction |

## Execution status
Static contract verification is executed in the delivery environment. PostgreSQL tests require an explicitly configured disposable loopback database and are not considered passed when skipped.
