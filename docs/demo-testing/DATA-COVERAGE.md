# P643 Demo Dataset Coverage

The opt-in local seeder creates a representative starter dataset, not a production copy and not a claim that every one of the 337+ database tables is populated. It is deliberately designed to make major workspaces discoverable and provide safe starting records for hands-on testing.

| Domain | Seeded records | Safe initial state |
|---|---|---|
| Identity/RBAC | 13 role accounts, memberships and outlet access | Shared generated local password; platform admin separated |
| SaaS/tenancy | Retail/bar operator, brand and distributor organisations; retail and bar outlets | Demo-only active tenants; no real licences |
| Catalogue | Beverage category and six fictional retail SKUs plus one distributor B2B SKU | Tax/HSN metadata explicitly marked placeholder |
| Inventory/procurement | Supplier, PO/line, stock balances/movements, batch/expiry, inventory stocktake, stock count and draft inter-outlet transfer | Fictional opening quantities; draft/counting states; no real GRN certification |
| Retail POS | Completed demo receipt, sale line, cash tender and pending return request | Local cash sample only; return remains pending and no refund is posted |
| Bar POS | Tables T01-T03, open tab and mocktail line | No captured payment; no alcohol licence claim |
| Shifts | One open retail shift and one closed bar shift with tender sample | Demo amounts only |
| CRM/loyalty | Two customers, empty loyalty accounts, a draft segment and pending privacy access request | No consent pre-granted; loyalty operations require user to capture consent |
| Brand portal | Brand profile, campaign target and relationship | Verification PENDING; campaign DRAFT |
| Distributor/trade | Distributor profile, pending outlet assignment, trade catalogue, trade order and distributor order | Profile PENDING; assignment PENDING; no real dispatch |
| Finance | Supplier invoice and operating expense | No posted GL journal or provider settlement |
| Device/offline | Pending POS device, diagnostic sync device/batch/event, cursor and command | Device trust PENDING; event REVIEW_REQUIRED; no financial posting |

## Not seeded intentionally

- Real or verified alcohol licences, legal publication approvals, excise authorisations or statutory tax classifications.
- Live payment-provider transactions, bank settlement evidence, real payouts or real customer data.
- Immutable consent/audit evidence rows; capture these interactively to test the append-only lifecycle.
- Posted accounting journals, period close approvals or statutory reports.
- Approved brand campaigns, verified distributor KYC or live marketing dispatch.
- Trusted device attestations, signed device command acknowledgements or offline financial posting.

These workflows remain testable through the UI by creating records and following their approval/review states. Some actions intentionally remain blocked until appropriate legal or finance controls are satisfied.
