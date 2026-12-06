import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { createHash, randomUUID } from 'node:crypto';
import { pool } from './pool.js';

type Row = Record<string, unknown>;
const enabled = process.env.DEMO_SEED_ENABLED === 'true';
const nodeEnv = process.env.NODE_ENV ?? 'development';
const password = process.env.DEMO_SEED_PASSWORD ?? '';
const roleOrg: Record<string, 'retail' | 'brand' | 'distributor' | 'platform'> = {
  PLATFORM_ADMIN: 'platform', RETAIL_OWNER: 'retail', RETAIL_MANAGER: 'retail', CASHIER: 'retail',
  OUTLET_MANAGER: 'retail', BAR_OWNER: 'retail', BAR_MANAGER: 'retail', BARTENDER: 'retail',
  BRAND_ADMIN: 'brand', BRAND_ANALYST: 'brand', DISTRIBUTOR_ADMIN: 'distributor', SALES_REP: 'distributor', AUDITOR: 'retail'
};
const roleOutlet: Record<string, 'retail' | 'bar' | 'both' | 'none'> = {
  PLATFORM_ADMIN: 'none', RETAIL_OWNER: 'both', RETAIL_MANAGER: 'retail', CASHIER: 'retail',
  OUTLET_MANAGER: 'both', BAR_OWNER: 'bar', BAR_MANAGER: 'bar', BARTENDER: 'bar',
  BRAND_ADMIN: 'none', BRAND_ANALYST: 'none', DISTRIBUTOR_ADMIN: 'none', SALES_REP: 'none', AUDITOR: 'both'
};
const client = await pool.connect();
let transaction = false;
const pkCache = new Map<string, string[]>();

function ident(value: string): string {
  if (!/^[a-z_][a-z0-9_]*$/.test(value)) throw new Error(`Unsafe SQL identifier: ${value}`);
  return `"${value}"`;
}

async function primaryKeys(table: string): Promise<string[]> {
  if (pkCache.has(table)) return pkCache.get(table)!;
  const result = await client.query(`
    SELECT a.attname AS column_name
    FROM pg_index i
    JOIN pg_class t ON t.oid=i.indrelid
    JOIN pg_namespace n ON n.oid=t.relnamespace
    JOIN LATERAL unnest(i.indkey) WITH ORDINALITY k(attnum,ord) ON TRUE
    JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum=k.attnum
    WHERE i.indisprimary AND n.nspname='public' AND t.relname=$1
    ORDER BY k.ord`, [table]);
  const columns = result.rows.map((r: { column_name: string }) => String(r.column_name));
  if (!columns.length) throw new Error(`No primary key found for ${table}`);
  pkCache.set(table, columns);
  return columns;
}

async function track(table: string, row: Row, seedKey: string): Promise<void> {
  const keys = await primaryKeys(table);
  const key: Row = {};
  for (const column of keys) {
    if (row[column] === undefined || row[column] === null) throw new Error(`Missing primary key ${table}.${column}`);
    key[column] = row[column];
  }
  await client.query(
    `INSERT INTO demo_seed_records(table_name,primary_key,seed_key) VALUES($1,$2::jsonb,$3) ON CONFLICT(table_name,primary_key) DO UPDATE SET seed_key=EXCLUDED.seed_key`,
    [table, JSON.stringify(key), seedKey]
  );
}

async function insert(table: string, data: Row, conflictColumns: string[], seedKey: string, shouldTrack = true): Promise<Row> {
  const columns = Object.keys(data);
  const values = columns.map((c) => data[c]);
  const updates = columns.filter((c) => !conflictColumns.includes(c));
  const conflict = conflictColumns.map(ident).join(',');
  const setClause = updates.length
    ? updates.map((c) => `${ident(c)}=EXCLUDED.${ident(c)}`).join(',')
    : `${ident(conflictColumns[0])}=EXCLUDED.${ident(conflictColumns[0])}`;
  const sql = `INSERT INTO ${ident(table)} (${columns.map(ident).join(',')}) VALUES (${values.map((_,i)=>`$${i+1}`).join(',')}) ON CONFLICT (${conflict}) DO UPDATE SET ${setClause} RETURNING *`;
  const result = await client.query(sql, values);
  const row = result.rows[0] as Row;
  if (shouldTrack) await track(table, row, seedKey);
  return row;
}

async function run(): Promise<void> {
  if (nodeEnv === 'production') throw new Error('Refusing to seed demo data when NODE_ENV=production.');
  if (!enabled) throw new Error('Demo seeding is disabled. Set DEMO_SEED_ENABLED=true for a local development database.');
  if (password.length < 14 || password.length > 128) throw new Error('DEMO_SEED_PASSWORD must be 14–128 characters.');
  if ((process.env.PGDATABASE ?? '').toLowerCase().includes('prod')) throw new Error('Refusing to seed a database whose name contains "prod".');

  await client.query('BEGIN'); transaction = true;
  const existingFixtures = await client.query('SELECT COUNT(*)::int AS count FROM demo_seed_records');
  if (Number(existingFixtures.rows[0].count) > 0) {
    const passwordHash = await bcrypt.hash(password, 12);
    await client.query(`UPDATE users SET password_hash=$1,status='ACTIVE',is_platform_admin=(email='platform.admin@demo.acp.local'),password_changed_at=NOW(),updated_at=NOW() WHERE email LIKE '%@demo.acp.local'`, [passwordHash]);
    await client.query('COMMIT'); transaction = false;
    const existingUsers = await client.query(`SELECT email FROM users WHERE email LIKE '%@demo.acp.local' ORDER BY email`);
    console.log('P643 demo dataset already exists; no fixture rows were overwritten. Demo passwords were refreshed from the supplied local password.');
    for (const item of existingUsers.rows as Array<{ email: string }>) console.log(`DEMO_CREDENTIAL|${String(item.email).split('@')[0].toUpperCase().replace(/\./g,'_')}|${item.email}`);
    return;
  }
  // Retire the single-tenant demo shell created by older versions of the user-only seeder.
  const legacy = await client.query(`SELECT id FROM organisations WHERE display_name='ACP Local Demo'`);
  if (legacy.rowCount) {
    const legacyId = legacy.rows[0].id;
    await client.query(`DELETE FROM user_outlet_access WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@demo.acp.local') AND outlet_id IN (SELECT id FROM outlets WHERE organisation_id=$1)`, [legacyId]);
    await client.query(`DELETE FROM organisation_memberships WHERE organisation_id=$1 AND user_id IN (SELECT id FROM users WHERE email LIKE '%@demo.acp.local')`, [legacyId]);
    await client.query(`UPDATE organisations SET status='SUSPENDED',updated_at=NOW() WHERE id=$1`, [legacyId]);
  }
  const org = async (type: string, displayName: string, profile: string): Promise<Row> => {
    const found = await client.query('SELECT * FROM organisations WHERE display_name=$1 ORDER BY created_at LIMIT 1', [displayName]);
    if (found.rowCount) {
      const updated = await client.query(`UPDATE organisations SET status='ACTIVE',organisation_profile=$2,updated_at=NOW() WHERE id=$1 RETURNING *`, [found.rows[0].id, profile]);
      await track('organisations', updated.rows[0], `org:${displayName}`); return updated.rows[0] as Row;
    }
    return insert('organisations', { legal_name: `${displayName} Demo Entity`, display_name: displayName, name: displayName, organisation_type: type, status: 'ACTIVE', country_code: 'IN', organisation_profile: profile }, ['id'], `org:${displayName}`);
  };
  const retailOrg = await org('RETAILER', 'ACP Local Demo Retail & Bar', 'HYBRID');
  const brandOrg = await org('BRAND', 'ACP Local Demo Brand', 'RETAIL_ONLY');
  const distributorOrg = await org('DISTRIBUTOR', 'ACP Local Demo Distributor', 'RETAIL_ONLY');
  const outlet = async (orgId: unknown, code: string, name: string, mode: string): Promise<Row> => insert('outlets', { organisation_id: orgId, outlet_code: code, name, operating_mode: mode, outlet_type: mode === 'BAR_ONLY' ? 'BAR' : 'RETAIL', state_code: 'KA', district: 'Bengaluru Urban', address: { line1: 'Demo address - not a real licensed premises', city: 'Bengaluru', state: 'Karnataka', country: 'IN' }, status: 'ACTIVE' }, ['organisation_id','outlet_code'], `outlet:${code}`);
  const retailOutlet = await outlet(retailOrg.id, 'DEMO-RETAIL-001', 'Demo Retail Outlet', 'RETAIL_ONLY');
  const barOutlet = await outlet(retailOrg.id, 'DEMO-BAR-001', 'Demo Bar Outlet', 'BAR_ONLY');

  const passwordHash = await bcrypt.hash(password, 12);
  const roleCodesResult = await client.query(`SELECT DISTINCT role_code FROM role_permissions WHERE role_code<>'' ORDER BY role_code`);
  const roleCodes = new Set<string>(roleCodesResult.rows.map((r: { role_code: string }) => String(r.role_code)));
  for (const role of Object.keys(roleOrg)) roleCodes.add(role);
  const users: Record<string, string> = {};
  const credentials: Array<{ role: string; email: string }> = [];
  for (const role of [...roleCodes].sort()) {
    const slug = role.toLowerCase().replace(/[^a-z0-9]+/g,'.').replace(/^\.|\.$/g,'');
    const email = `${slug}@demo.acp.local`;
    const isPlatform = role === 'PLATFORM_ADMIN';
    const user = await insert('users', { email, display_name: `Demo ${role.replace(/_/g,' ')}`, password_hash: passwordHash, status: 'ACTIVE', is_platform_admin: isPlatform }, ['email'], `user:${role}`, false);
    users[role] = String(user.id); credentials.push({ role, email });
    const target = roleOrg[role] ?? 'retail';
    if (!isPlatform) {
      const orgId = target === 'brand' ? brandOrg.id : target === 'distributor' ? distributorOrg.id : retailOrg.id;
      await insert('organisation_memberships', { user_id: user.id, organisation_id: orgId, role_code: role, status: 'ACTIVE' }, ['user_id','organisation_id'], `membership:${role}`);
      const access = roleOutlet[role] ?? 'none';
      if (access === 'retail' || access === 'both') await insert('user_outlet_access', { user_id: user.id, outlet_id: retailOutlet.id }, ['user_id','outlet_id'], `access:${role}:retail`);
      if (access === 'bar' || access === 'both') await insert('user_outlet_access', { user_id: user.id, outlet_id: barOutlet.id }, ['user_id','outlet_id'], `access:${role}:bar`);
    }
  }

  const category = await insert('product_categories', { organisation_id: retailOrg.id, name: 'Demo Beverages' }, ['organisation_id','name'], 'category:beverages');
  const productFixtures = [
    ['DEMO-WATER-500','Demo Still Water 500ml','WATER',500,0,'890000000500'],
    ['DEMO-SODA-330','Demo Soda 330ml','SOFT_DRINK',330,0,'890000000330'],
    ['DEMO-MOCKTAIL-250','Demo Citrus Mocktail 250ml','MOCKTAIL',250,0,'890000000250'],
    ['DEMO-SPIRIT-750','Demo Spirit Product 750ml (Fictional)','SPIRIT',750,40,'890000000750'],
    ['DEMO-BEER-650','Demo Malt Beverage 650ml (Fictional)','BEER',650,5,'890000000650'],
    ['DEMO-WINE-750','Demo Table Beverage 750ml (Fictional)','WINE',750,12,'890000000751']
  ] as const;
  const retailBarcodes = productFixtures.map(([, , , , , barcode]) => barcode);
  if (new Set(retailBarcodes).size !== retailBarcodes.length) throw new Error('Demo retail product fixture barcodes must be unique.');
  const products: Row[] = [];
  for (const [sku,name,type,size,abv,barcode] of productFixtures) {
    products.push(await insert('products', { organisation_id: retailOrg.id, category_id: category.id, sku, barcode, name, brand: 'ACP Demo House', product_type: type, pack_size_ml: size, units_per_case: 12, abv, hsn_code: '2202', tax_code: 'DEMO-NOT-STATUTORY', status: 'ACTIVE', metadata: { demo: true, legal_notice: 'Fictional test fixture; not a real brand or statutory tax classification.' } }, ['organisation_id','sku'], `product:${sku}`));
  }
  const water = products[0], soda = products[1], mocktail = products[2], spirit = products[3];
  const distributorCategory = await insert('product_categories', { organisation_id: distributorOrg.id, name: 'Demo Distributor Catalogue' }, ['organisation_id','name'], 'category:distributor');
  const distributorWater = await insert('products', { organisation_id: distributorOrg.id, category_id: distributorCategory.id, sku: 'DEMO-DIST-WATER-500', barcode: '890000000701', name: 'Demo Distributor Still Water 500ml', brand: 'Demo Distributor House', product_type: 'WATER', pack_size_ml: 500, units_per_case: 24, abv: 0, hsn_code: '2202', tax_code: 'DEMO-NOT-STATUTORY', status: 'ACTIVE', metadata: { demo: true, legal_notice: 'Fictional B2B catalogue fixture; not a real product or statutory classification.' } }, ['organisation_id','sku'], 'product:distributor-water');
  for (const [product,channel,price,volume] of [[water,'RETAIL',50,null],[soda,'RETAIL',40,null],[mocktail,'BAR_PACKAGED',250,null],[spirit,'BAR_BOTTLE',1800,null]] as const) {
    await insert('outlet_product_prices', { organisation_id: retailOrg.id, outlet_id: product === mocktail || product === spirit ? barOutlet.id : retailOutlet.id, product_id: product.id, channel, volume_ml: volume, unit_price: price, tax_rate: 0, created_by: users.RETAIL_OWNER }, ['id'], `price:${product.sku}:${channel}`);
  }
  const promotion = await insert('catalogue_promotions', { organisation_id: retailOrg.id, outlet_id: retailOutlet.id, code: 'DEMO10', name: 'Demo Ten Percent Preview', description: 'Preview-only local demo promotion.', status: 'DRAFT', discount_type: 'PERCENT', discount_value: 10, max_discount_minor: 10000, min_subtotal_minor: 0, channel: 'RETAIL', eligible_product_ids: [water.id], starts_at: new Date().toISOString(), ends_at: new Date(Date.now()+7*86400000).toISOString(), created_by: users.RETAIL_OWNER }, ['id'], 'promotion:demo10');
  await insert('catalogue_promotion_events', { organisation_id: retailOrg.id, promotion_id: promotion.id, event_type: 'CREATED', actor_user_id: users.RETAIL_OWNER, details: { demo: true } }, ['id'], 'promotion-event');

  const supplier = await insert('suppliers', { organisation_id: retailOrg.id, name: 'Demo Beverage Supplier', supplier_code: 'DEMO-SUP-001', contact: { email: 'supplier@demo.acp.local', phone: '+910000000001' }, status: 'ACTIVE' }, ['organisation_id','supplier_code'], 'supplier:demo');
  const po = await insert('purchase_orders', { organisation_id: retailOrg.id, outlet_id: retailOutlet.id, supplier_id: supplier.id, po_number: 'DEMO-PO-001', status: 'PART_RECEIVED', expected_at: '2026-12-01' }, ['organisation_id','po_number'], 'purchase-order:demo');
  const purchaseLine = await insert('purchase_order_lines', { purchase_order_id: po.id, product_id: water.id, ordered_units: 100, received_units: 80, unit_cost: 8.5 }, ['id'], 'purchase-order-line:water');
  let waterReceiptMovement: Row | undefined;
  for (const p of products) {
    const qty = p.id === water.id ? 80 : p.id === spirit.id ? 24 : 100;
    await insert('stock_balances', { organisation_id: retailOrg.id, outlet_id: retailOutlet.id, product_id: p.id, quantity_units: qty }, ['outlet_id','product_id'], `stock:retail:${p.sku}`);
    const receiptMovement = await insert('stock_movements', { organisation_id: retailOrg.id, outlet_id: retailOutlet.id, product_id: p.id, movement_type: 'RECEIPT', quantity_units: qty, reference_type: 'DEMO_SEED', reference_id: po.id, notes: 'Fictional opening demo stock; not a statutory stock receipt.', created_by: users.RETAIL_OWNER }, ['id'], `stock-movement:${p.sku}`);
    if (p.id === water.id) waterReceiptMovement = receiptMovement;
  }
  const inventoryBatch = await insert('inventory_batches', { organisation_id: retailOrg.id, outlet_id: retailOutlet.id, product_id: water.id, batch_number: 'DEMO-BATCH-WATER-001', received_units: 80, remaining_units: 80, expiry_date: '2027-12-31', created_by: users.RETAIL_OWNER }, ['organisation_id','outlet_id','product_id','batch_number'], 'inventory-batch:water');
  if (!waterReceiptMovement) throw new Error('Demo water receipt movement was not created.');
  await insert('inventory_batch_movements', { organisation_id: retailOrg.id, outlet_id: retailOutlet.id, product_id: water.id, batch_id: inventoryBatch.id, stock_movement_id: waterReceiptMovement.id, movement_type: 'RECEIPT', direction: 'INCREASE', quantity_units: 80 }, ['id'], 'inventory-batch-movement:receipt');
  const stocktake = await insert('inventory_stocktakes', { organisation_id: retailOrg.id, outlet_id: retailOutlet.id, status: 'COUNTING', notes: 'Demo stocktake in progress.', counted_by: users.RETAIL_MANAGER }, ['id'], 'inventory-stocktake');
  await insert('inventory_stocktake_lines', { stocktake_id: stocktake.id, product_id: water.id, expected_units: 78, counted_units: 76 }, ['id'], 'inventory-stocktake-line');
  const stockCount = await insert('stock_counts', { organisation_id: retailOrg.id, outlet_id: retailOutlet.id, status: 'OPEN', counted_by: users.RETAIL_MANAGER }, ['id'], 'stock-count');
  await insert('stock_count_lines', { stock_count_id: stockCount.id, product_id: water.id, expected_units: 78, counted_units: 76 }, ['id'], 'stock-count-line');
  const transfer = await insert('stock_transfers', { organisation_id: retailOrg.id, transfer_number: 'DEMO-TRANSFER-001', source_outlet_id: retailOutlet.id, destination_outlet_id: barOutlet.id, status: 'DRAFT', notes: 'Draft demo transfer; not dispatched.', created_by: users.RETAIL_OWNER }, ['organisation_id','transfer_number'], 'stock-transfer');
  await insert('stock_transfer_lines', { transfer_id: transfer.id, product_id: water.id, requested_units: 12 }, ['transfer_id','product_id'], 'stock-transfer-line');
  const inventoryCostLayer = await insert('inventory_cost_layers', { organisation_id: retailOrg.id, outlet_id: retailOutlet.id, product_id: water.id, source_type: 'OPENING', source_id: po.id, source_line_id: purchaseLine.id, received_units: 80, remaining_units: 80, unit_cost: 8.5, currency: 'INR' }, ['organisation_id','outlet_id','source_type','source_line_id'], 'inventory-cost-layer:water');

  const customer = await insert('customers', { organisation_id: retailOrg.id, display_name: 'Demo Customer One', phone_e164: '+910000000101', email: 'customer.one@demo.acp.local', status: 'ACTIVE', preferences: { preferred_channel: 'IN_STORE' }, marketing_profile: { segment: 'DEMO' } }, ['organisation_id','phone_e164'], 'customer:one');
  await insert('loyalty_accounts', { organisation_id: retailOrg.id, customer_id: customer.id, points_balance: 0, status: 'ACTIVE' }, ['customer_id'], 'loyalty-account:one');
  const customer2 = await insert('customers', { organisation_id: retailOrg.id, display_name: 'Demo Customer Two', phone_e164: '+910000000102', email: 'customer.two@demo.acp.local', status: 'ACTIVE' }, ['organisation_id','phone_e164'], 'customer:two');
  await insert('loyalty_accounts', { organisation_id: retailOrg.id, customer_id: customer2.id, points_balance: 0, status: 'ACTIVE' }, ['customer_id'], 'loyalty-account:two');
  await insert('customer_segments', { organisation_id: retailOrg.id, name: 'Demo New Customers', criteria: { demo: true, segment: 'NEW' }, active: true, created_by: users.RETAIL_OWNER }, ['id'], 'customer-segment');
  await insert('privacy_requests', { requester_ref_hash: createHash('sha256').update('customer.one@demo.acp.local').digest('hex'), request_type: 'ACCESS', status: 'received', organisation_id: retailOrg.id, customer_id: customer.id, requester_email: customer.email, created_by: users.RETAIL_OWNER }, ['id'], 'privacy-request');

  const sale = await insert('retail_sales', { organisation_id: retailOrg.id, outlet_id: retailOutlet.id, receipt_number: 'DEMO-R-0001', status: 'COMPLETED', subtotal: 100, tax_total: 0, discount_total: 0, grand_total: 100, payment_status: 'PAID', idempotency_key: 'demo-retail-sale-0001', cashier_id: users.CASHIER, customer_id: customer.id }, ['outlet_id','idempotency_key'], 'retail-sale:one');
  const saleLine = await insert('retail_sale_lines', { sale_id: sale.id, product_id: water.id, quantity_units: 2, unit_price: 50, tax_amount: 0, line_total: 100 }, ['id'], 'retail-sale-line:one');
  const saleMovement = await insert('stock_movements', { organisation_id: retailOrg.id, outlet_id: retailOutlet.id, product_id: water.id, movement_type: 'SALE', quantity_units: 2, reference_type: 'RETAIL_SALE', reference_id: sale.id, notes: 'Demo retail sale stock depletion.', created_by: users.CASHIER }, ['id'], 'stock-movement:retail-sale');
  await insert('inventory_batch_movements', { organisation_id: retailOrg.id, outlet_id: retailOutlet.id, product_id: water.id, batch_id: inventoryBatch.id, stock_movement_id: saleMovement.id, movement_type: 'CONSUME', direction: 'DECREASE', quantity_units: 2 }, ['id'], 'inventory-batch-movement:sale');
  await client.query('UPDATE stock_balances SET quantity_units=quantity_units-2,updated_at=NOW() WHERE outlet_id=$1 AND product_id=$2', [retailOutlet.id, water.id]);
  await client.query('UPDATE inventory_batches SET remaining_units=remaining_units-2 WHERE id=$1', [inventoryBatch.id]);
  await client.query('UPDATE inventory_cost_layers SET remaining_units=remaining_units-2 WHERE id=$1', [inventoryCostLayer.id]);
  await client.query('UPDATE retail_sale_lines SET stock_movement_id=$1 WHERE id=$2', [saleMovement.id, saleLine.id]);
  await insert('inventory_cost_consumption_events', { organisation_id: retailOrg.id, outlet_id: retailOutlet.id, product_id: water.id, source_type: 'RETAIL_SALE', source_id: sale.id, movement_id: saleMovement.id, requested_units: 2, covered_units: 2, extended_cost: 17, fully_costed: true }, ['id'], 'inventory-cost-event:retail-sale');
  await insert('inventory_cost_consumptions', { organisation_id: retailOrg.id, outlet_id: retailOutlet.id, product_id: water.id, cost_layer_id: inventoryCostLayer.id, movement_id: saleMovement.id, source_type: 'RETAIL_SALE', source_id: sale.id, quantity_units: 2, unit_cost: 8.5, extended_cost: 17 }, ['id'], 'inventory-cost-consumption:retail-sale');
  await insert('sale_payments', { organisation_id: retailOrg.id, sale_id: sale.id, method: 'CASH', amount: 100, reference: 'DEMO-CASH-001', status: 'CAPTURED' }, ['id'], 'retail-sale-payment:one');
  await insert('retail_returns', { organisation_id: retailOrg.id, outlet_id: retailOutlet.id, original_sale_id: sale.id, return_no: 'DEMO-RET-001', reason: 'Demo inspection request - no refund posted', amount: 20, status: 'pending' }, ['outlet_id','return_no'], 'retail-return:pending');

  for (const [code,capacity] of [['T01',4],['T02',2],['T03',6]] as const) {
    await insert('bar_service_tables', { outlet_id: barOutlet.id, table_code: code, capacity, active: true }, ['outlet_id','table_code'], `bar-table:${code}`);
  }
  const ticket = await insert('bar_tickets', { organisation_id: retailOrg.id, outlet_id: barOutlet.id, ticket_number: 'DEMO-B-0001', table_label: 'T01', status: 'OPEN', subtotal: 250, tax_total: 0, discount_total: 0, grand_total: 250, opened_by: users.BARTENDER }, ['outlet_id','ticket_number'], 'bar-ticket:one');
  await insert('bar_ticket_lines', { ticket_id: ticket.id, product_id: mocktail.id, line_type: 'BOTTLE', quantity: 1, volume_ml: 250, unit_price: 250, tax_amount: 0, line_total: 250 }, ['id'], 'bar-ticket-line:one');
  await insert('bar_ticket_actions', { ticket_id: ticket.id, action: 'DEMO_TICKET_OPENED', actor_user_id: users.BARTENDER, reason: 'Seeded demo ticket', payload: { demo: true } }, ['id'], 'bar-ticket-action');
  await insert('bar_service_periods', { outlet_id: barOutlet.id, name: 'Demo Evening Service', starts_at: '17:00', ends_at: '23:00', active: true }, ['id'], 'bar-service-period');
  await insert('peg_measures', { organisation_id: retailOrg.id, name: 'Demo 30ml Measure', volume_ml: 30, is_default: true }, ['organisation_id','name'], 'peg-measure-30');
  await insert('peg_measures', { organisation_id: retailOrg.id, name: 'Demo 60ml Measure', volume_ml: 60, is_default: false }, ['organisation_id','name'], 'peg-measure-60');
  const shift = await insert('outlet_shifts', { organisation_id: retailOrg.id, outlet_id: retailOutlet.id, shift_code: 'DEMO-SHIFT-OPEN', status: 'OPEN', opened_by: users.RETAIL_MANAGER, opening_cash: 2000, notes: 'Demo open shift.' }, ['outlet_id','shift_code'], 'shift:open');
  await insert('shift_tenders', { shift_id: shift.id, method: 'CASH', expected_amount: 100, declared_amount: 100, variance: 0 }, ['id'], 'shift-tender:open');
  await insert('outlet_shifts', { organisation_id: retailOrg.id, outlet_id: barOutlet.id, shift_code: 'DEMO-SHIFT-CLOSED', status: 'CLOSED', opened_by: users.BAR_MANAGER, closed_by: users.BAR_OWNER, opening_cash: 1000, closing_cash_declared: 1250, expected_cash: 1250, cash_variance: 0, closed_at: new Date().toISOString(), notes: 'Demo closed shift.' }, ['outlet_id','shift_code'], 'shift:closed');

  await insert('brand_profiles', { organisation_id: brandOrg.id, brand_name: 'Demo House Brand', description: 'Fictional demo brand profile.', website: 'https://example.invalid/demo-brand', verification_status: 'PENDING' }, ['organisation_id'], 'brand-profile');
  await insert('trade_partner_profiles', { organisation_id: brandOrg.id, partner_type: 'BRAND', public_name: 'Demo House Brand', contact_email: 'brand@demo.acp.local', contact_phone: '+910000000201', status: 'DRAFT' }, ['organisation_id'], 'brand-trade-profile');
  await insert('distributor_profiles', { organisation_id: distributorOrg.id, public_name: 'Demo Regional Distributor', territory: { state: 'KA', region: 'Bengaluru Demo' }, verification_status: 'PENDING', contact: { email: 'distribution@demo.acp.local' }, contact_email: 'distribution@demo.acp.local', contact_phone: '+910000000301' }, ['organisation_id'], 'distributor-profile');
  await insert('trade_partner_profiles', { organisation_id: distributorOrg.id, partner_type: 'DISTRIBUTOR', public_name: 'Demo Regional Distributor', contact_email: 'distribution@demo.acp.local', contact_phone: '+910000000301', status: 'DRAFT' }, ['organisation_id'], 'distributor-trade-profile');
  await insert('trade_relationships', { supplier_organisation_id: brandOrg.id, buyer_organisation_id: retailOrg.id, status: 'ACTIVE', requested_by: users.BRAND_ADMIN, decided_by: users.PLATFORM_ADMIN, decided_at: new Date().toISOString() }, ['supplier_organisation_id','buyer_organisation_id'], 'relationship:brand-retailer');
  await insert('trade_relationships', { supplier_organisation_id: distributorOrg.id, buyer_organisation_id: retailOrg.id, status: 'ACTIVE', requested_by: users.DISTRIBUTOR_ADMIN, decided_by: users.PLATFORM_ADMIN, decided_at: new Date().toISOString() }, ['supplier_organisation_id','buyer_organisation_id'], 'relationship:distributor-retailer');
  const campaign = await insert('brand_campaigns', { organisation_id: brandOrg.id, name: 'Demo Awareness Campaign', objective: 'PRODUCT_AWARENESS', starts_at: new Date().toISOString(), ends_at: new Date(Date.now()+14*86400000).toISOString(), status: 'DRAFT', created_by: users.BRAND_ADMIN }, ['id'], 'brand-campaign');
  await insert('brand_campaign_outlets', { campaign_id: campaign.id, outlet_id: retailOutlet.id }, ['campaign_id','outlet_id'], 'brand-campaign-outlet');
  await insert('brand_assets', { organisation_id: brandOrg.id, campaign_id: campaign.id, asset_uri: 'https://example.invalid/demo-brand-guidelines.pdf', asset_type: 'GUIDELINE_REFERENCE' }, ['id'], 'brand-asset');
  const scheme = await insert('trade_schemes', { brand_org_id: brandOrg.id, name: 'Demo Trade Engagement Scheme', description: 'Draft-only fictional scheme.', starts_at: new Date().toISOString(), ends_at: new Date(Date.now()+30*86400000).toISOString(), status: 'DRAFT' }, ['id'], 'trade-scheme');
  await insert('trade_scheme_participants', { scheme_id: scheme.id, outlet_id: retailOutlet.id, status: 'ENROLLED' }, ['scheme_id','outlet_id'], 'trade-scheme-participant');
  await insert('field_visits', { organisation_id: distributorOrg.id, outlet_id: retailOutlet.id, representative_id: users.SALES_REP, visit_status: 'PLANNED', notes: 'Demo planned outlet visit.', audit_payload: { demo: true } }, ['id'], 'field-visit');
  await insert('distributor_outlet_assignments', { distributor_org_id: distributorOrg.id, outlet_id: retailOutlet.id, territory_code: 'KA-BLR-DEMO', status: 'PENDING', assigned_by: users.PLATFORM_ADMIN, assignment_note: 'Demo assignment only.' }, ['distributor_org_id','outlet_id'], 'distributor-assignment');
  await insert('trade_catalogue_items', { supplier_organisation_id: distributorOrg.id, product_id: distributorWater.id, trade_sku: 'DEMO-TRADE-WATER', trade_price: 35, minimum_order_quantity: 1, status: 'ACTIVE' }, ['supplier_organisation_id','product_id'], 'trade-catalogue-water');
  const tradeOrder = await insert('trade_orders', { order_number: 'DEMO-TRADE-0001', supplier_organisation_id: distributorOrg.id, buyer_organisation_id: retailOrg.id, status: 'SUBMITTED', subtotal: 350, notes: 'Demo trade order; no real fulfilment.', created_by: users.RETAIL_OWNER }, ['buyer_organisation_id','order_number'], 'trade-order');
  await insert('trade_order_lines', { trade_order_id: tradeOrder.id, product_id: distributorWater.id, quantity: 10, unit_price: 35, line_total: 350 }, ['id'], 'trade-order-line');
  const distOrder = await insert('distributor_orders', { organisation_id: distributorOrg.id, outlet_id: retailOutlet.id, order_number: 'DEMO-DIST-0001', status: 'SUBMITTED' }, ['organisation_id','order_number'], 'distributor-order');
  await insert('distributor_order_lines', { order_id: distOrder.id, product_id: distributorWater.id, quantity: 10, quoted_price: 35 }, ['id'], 'distributor-order-line');

  await insert('supplier_invoices', { organisation_id: retailOrg.id, supplier_id: supplier.id, outlet_id: retailOutlet.id, invoice_number: 'DEMO-INV-001', invoice_date: '2026-11-01', due_date: '2026-12-01', total_amount: 850, status: 'OPEN' }, ['organisation_id','invoice_number'], 'supplier-invoice');
  await insert('expenses', { organisation_id: retailOrg.id, outlet_id: retailOutlet.id, category: 'DEMO_OPERATIONS', description: 'Demo operating expense - not a real payable', amount: 250, expense_date: '2026-11-10', payment_method: 'CASH', reference: 'DEMO-EXP-001', created_by: users.RETAIL_OWNER }, ['id'], 'expense');
  await insert('report_definitions', { organisation_id: retailOrg.id, report_key: 'DEMO_DAILY_SALES', configuration: { demo: true, description: 'Local demo daily sales report' }, enabled: true }, ['organisation_id','report_key'], 'report-definition');
  await insert('report_runs', { organisation_id: retailOrg.id, report_key: 'DEMO_DAILY_SALES', parameters: { outlet_id: retailOutlet.id }, status: 'QUEUED', requested_by: users.RETAIL_OWNER }, ['id'], 'report-run');
  const accounts: Record<string,string> = {};
  for (const [code,name,type] of [['1000','Demo Cash','ASSET'],['1200','Demo Inventory','ASSET'],['2000','Demo Supplier Payable','LIABILITY'],['4000','Demo Sales Income','INCOME'],['5000','Demo Operating Expense','EXPENSE']] as const) {
    const account = await insert('finance_accounts', { organisation_id: retailOrg.id, code, name, account_type: type, is_system: false, is_active: true }, ['organisation_id','code'], `finance-account:${code}`);
    accounts[code] = String(account.id);
  }
  await insert('p536_accounting_periods', { organisation_id: retailOrg.id, period_name: 'Demo November 2026', starts_on: '2026-11-01', ends_on: '2026-11-30', status: 'OPEN' }, ['organisation_id','starts_on','ends_on'], 'accounting-period');
  await insert('p536_accounting_mappings', { organisation_id: retailOrg.id, event_type: 'SALES', debit_account_id: accounts['1000'], credit_account_id: accounts['4000'], inventory_account_id: accounts['1200'], is_active: true, created_by: users.RETAIL_OWNER }, ['organisation_id','event_type'], 'accounting-mapping-sales');
  await insert('supplier_payments', { organisation_id: retailOrg.id, supplier_id: supplier.id, outlet_id: retailOutlet.id, payment_number: 'DEMO-AP-PAY-001', payment_date: '2026-11-16', amount: 250, payment_method: 'BANK_TRANSFER', reference: 'DEMO-PENDING-PAYMENT', status: 'DRAFT', idempotency_key: 'demo-ap-payment-001', created_by: users.RETAIL_OWNER }, ['organisation_id','payment_number'], 'supplier-payment-draft');

  const deviceId = randomUUID();
  const fingerprint = createHash('sha256').update('ACP-P643-DEMO-DEVICE').digest('hex');
  const device = await insert('pos_devices', { id: deviceId, organisation_id: retailOrg.id, device_name: 'Demo POS Browser Device', platform: 'BROWSER', public_key_pem: `-----BEGIN PUBLIC KEY-----\n${'D'.repeat(96)}\n-----END PUBLIC KEY-----`, key_fingerprint: fingerprint, status: 'PENDING', created_by: users.PLATFORM_ADMIN }, ['id'], 'pos-device');
  await insert('offline_sync_devices', { id: device.id, organisation_id: retailOrg.id, outlet_id: retailOutlet.id, label: 'Demo Offline POS Device', status: 'ACTIVE' }, ['id'], 'offline-device');
  const payloadHash = createHash('sha256').update('P643-DEMO-OFFLINE-DIAGNOSTIC').digest('hex');
  const batchId = randomUUID();
  await insert('offline_sync_batches', { id: batchId, organisation_id: retailOrg.id, outlet_id: retailOutlet.id, device_id: device.id, payload_hash: payloadHash, event_count: 1, status: 'REVIEW_REQUIRED', submitted_by: users.PLATFORM_ADMIN, acknowledged_through_sequence: 0, gap_detected: false, client_schema_version: 1 }, ['id'], 'offline-batch');
  await insert('offline_sync_events', { organisation_id: retailOrg.id, outlet_id: retailOutlet.id, device_id: device.id, batch_id: batchId, event_id: 'p643-demo-event-0001', sequence_no: 1, event_type: 'DEVICE_DIAGNOSTIC', payload: { demo: true, message: 'Fictional offline diagnostic; no financial posting.' }, payload_hash: payloadHash, status: 'REVIEW_REQUIRED' }, ['id'], 'offline-event');
  await insert('offline_sync_audit', { organisation_id: retailOrg.id, batch_id: batchId, actor_user_id: users.PLATFORM_ADMIN, action: 'BATCH_RECEIVED', details: { demo: true, note: 'Seeded diagnostic batch only.' } }, ['id'], 'offline-audit');
  await insert('p640_device_sync_cursors', { organisation_id: retailOrg.id, outlet_id: retailOutlet.id, device_id: device.id, highest_contiguous_sequence: 0, highest_observed_sequence: 1, last_batch_id: batchId }, ['organisation_id','device_id'], 'offline-sync-cursor');
  await insert('p641_device_commands', { organisation_id: retailOrg.id, device_id: device.id, command_type: 'CONFIG_REFRESH', command_payload: { demo: true }, reason: 'Demo configuration refresh command', status: 'PENDING', created_by: users.PLATFORM_ADMIN, expires_at: new Date(Date.now()+24*3600000).toISOString() }, ['id'], 'device-command');

  const seededCount = await client.query('SELECT COUNT(*)::int AS count FROM demo_seed_records');
  await client.query('COMMIT'); transaction = false;
  console.log(`P643 demo dataset seeded. Registered fixture rows: ${seededCount.rows[0].count}.`);
  console.log(`Demo organisations: ${retailOrg.id}, ${brandOrg.id}, ${distributorOrg.id}`);
  console.log(`Demo outlets: ${retailOutlet.id}, ${barOutlet.id}`);
  for (const item of credentials) console.log(`DEMO_CREDENTIAL|${item.role}|${item.email}`);
  console.log('Fictional fixture notice: no real licence, tax classification, provider payment, settlement or legal approval is represented.');
}

try {
  await run();
} catch (error) {
  if (transaction) await client.query('ROLLBACK').catch(() => undefined);
  console.error('[demo-seed] failed:', error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
