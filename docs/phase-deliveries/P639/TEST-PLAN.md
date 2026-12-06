# P639 test plan

- Unit policy tests: latest purpose consent, global consumer flag/legal approval, redemption bounds.
- HTTP boundary tests: unauthenticated customer, consent, loyalty and privacy operations; consumer discovery default-off.
- Browser source test: customer creation, consent withdrawal and privacy request intake.
- Database acceptance required before closure: clean install and P638 upgrade; immutable triggers; tenant isolation; customer/sale FK; loyalty concurrency, duplicate idempotency, insufficient points, refund reversal, consent withdrawal ordering and privacy retention.
- Browser/API/DB E2E and accessibility are not claimed until executed in a configured environment.
