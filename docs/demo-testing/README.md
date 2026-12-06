# Demo Role Login and Test Pack

This folder contains a separate test guide for every seeded application role. The seed process creates the following 13 roles.

| Role | Login email | Password | Test guide |
|---|---|---|---|
| `PLATFORM_ADMIN` | `platform.admin@demo.acp.local` | Shared password in root `.demo-credentials.txt` | [Open PLATFORM_ADMIN.md](roles/PLATFORM_ADMIN.md) |
| `RETAIL_OWNER` | `retail.owner@demo.acp.local` | Shared password in root `.demo-credentials.txt` | [Open RETAIL_OWNER.md](roles/RETAIL_OWNER.md) |
| `RETAIL_MANAGER` | `retail.manager@demo.acp.local` | Shared password in root `.demo-credentials.txt` | [Open RETAIL_MANAGER.md](roles/RETAIL_MANAGER.md) |
| `CASHIER` | `cashier@demo.acp.local` | Shared password in root `.demo-credentials.txt` | [Open CASHIER.md](roles/CASHIER.md) |
| `OUTLET_MANAGER` | `outlet.manager@demo.acp.local` | Shared password in root `.demo-credentials.txt` | [Open OUTLET_MANAGER.md](roles/OUTLET_MANAGER.md) |
| `BAR_OWNER` | `bar.owner@demo.acp.local` | Shared password in root `.demo-credentials.txt` | [Open BAR_OWNER.md](roles/BAR_OWNER.md) |
| `BAR_MANAGER` | `bar.manager@demo.acp.local` | Shared password in root `.demo-credentials.txt` | [Open BAR_MANAGER.md](roles/BAR_MANAGER.md) |
| `BARTENDER` | `bartender@demo.acp.local` | Shared password in root `.demo-credentials.txt` | [Open BARTENDER.md](roles/BARTENDER.md) |
| `BRAND_ADMIN` | `brand.admin@demo.acp.local` | Shared password in root `.demo-credentials.txt` | [Open BRAND_ADMIN.md](roles/BRAND_ADMIN.md) |
| `BRAND_ANALYST` | `brand.analyst@demo.acp.local` | Shared password in root `.demo-credentials.txt` | [Open BRAND_ANALYST.md](roles/BRAND_ANALYST.md) |
| `DISTRIBUTOR_ADMIN` | `distributor.admin@demo.acp.local` | Shared password in root `.demo-credentials.txt` | [Open DISTRIBUTOR_ADMIN.md](roles/DISTRIBUTOR_ADMIN.md) |
| `SALES_REP` | `sales.rep@demo.acp.local` | Shared password in root `.demo-credentials.txt` | [Open SALES_REP.md](roles/SALES_REP.md) |
| `AUDITOR` | `auditor@demo.acp.local` | Shared password in root `.demo-credentials.txt` | [Open AUDITOR.md](roles/AUDITOR.md) |

## Password handling

A strong password is generated locally or chosen interactively at seed time. All role accounts share that password for convenience in a disposable development environment. The root `.demo-credentials.txt` file is generated with restrictive permissions and is git-ignored. If the file is lost, reseed with a new password.

## Recommended test order

1. Platform Administrator — verify tenant/outlet and role setup.
2. Retail Owner / Bar Owner — verify operational setup.
3. Retail Manager / Bar Manager / Outlet Manager — verify day-to-day management.
4. Cashier / Bartender — verify frontline workflows and least privilege.
5. Brand Administrator / Brand Analyst — verify brand portal separation.
6. Distributor Administrator / Sales Representative — verify distributor and field workflows.
7. Auditor — verify read-only evidence access.

## Important demo-data boundaries

- All organisations, people, products, phone numbers, addresses, orders and financial examples are fictional.
- Demo outlet licence records are intentionally absent; no alcohol-sale legal approval is implied.
- Brand and distributor verification remain PENDING; campaign/scheme remain DRAFT.
- Device trust remains PENDING; offline diagnostic events remain REVIEW_REQUIRED.
- Seeded sample payments are local CASH records only; no provider payment is captured.
- Tax codes and HSN values in demo fixtures are placeholders, not statutory classifications.
- AI, live provider dispatch, live payments, consumer purchase and offline financial posting remain disabled.
- Test results must be marked NOT RUN until actually executed.
