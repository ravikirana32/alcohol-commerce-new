# P639 implementation notes

## API
- `apps/api/src/routes/customerExperience.ts`
- `apps/api/src/services/p639CustomerExperiencePolicy.ts`
- `apps/api/src/db/300_p639_crm_loyalty_consumer.sql` — includes composite organisation/customer/sale foreign keys and append-only profile, consent, loyalty and sale-link evidence.

## Web
- `apps/web/src/components/CustomerExperienceWorkspace.tsx`
- `apps/web/src/App.tsx`
- `apps/web/src/actionPermissions.ts`

## Safety model
Customer endpoints require authenticated organisation context and `crm:read` / `crm:manage`. Consumer discovery is a read-only endpoint, requires `CONSUMER_DISCOVERY_ENABLED=true`, jurisdiction code, listing publication and a matching legal reference. It intentionally omits purchase, booking, stock and pricing data. Privacy requests are queued for review, not automatically executed.
