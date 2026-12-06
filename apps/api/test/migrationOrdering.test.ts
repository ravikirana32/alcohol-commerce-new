import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const dbDir = fileURLToPath(new URL('../src/db/', import.meta.url));

describe('database migration ordering', () => {
  const files = fs.readdirSync(dbDir).filter((name) => /^\d+_.*\.sql$/.test(name)).sort();

  it('creates the phase delivery register before P151 and P176 seed migrations', () => {
    const createIndex = files.indexOf('150_z_phase_delivery_register.sql');
    expect(createIndex).toBeGreaterThanOrEqual(0);
    expect(createIndex).toBeLessThan(files.indexOf('151_p151_complete_implementation_gap_closure.sql'));
    expect(createIndex).toBeLessThan(files.indexOf('176_p176_complete_backend_implementation.sql'));
  });

  it('runs outlet price and idempotency schema after foundational bar tables', () => {
    expect(files.indexOf('203_p203_outlet_product_prices.sql')).toBeGreaterThan(files.indexOf('008_bar_pos.sql'));
    expect(files.indexOf('208_p208_retail_checkout_integrity.sql')).toBeGreaterThan(files.indexOf('203_p203_outlet_product_prices.sql'));
  });

  it('keeps reviewed duplicate-prefix migrations in deterministic dependency order', () => {
    const expectedSequence = [
      '150_p150_enterprise_platform_excellence.sql',
      '150_z_phase_delivery_register.sql',
      '151_p151_complete_implementation_gap_closure.sql',
      '151_p151_p175_phase_delivery_register.sql',
      '176_p176_complete_backend_implementation.sql',
      '176_p176_p200_delivery_register.sql',
      '223_p521_finance_accounting.sql',
      '223_p523_trade_portals.sql'
    ];
    const actualSequence = files.filter((name) => expectedSequence.includes(name));
    expect(actualSequence).toEqual(expectedSequence);
  });

  it('keeps P586-P597 migrations in deterministic dependency order', () => {
    const expected = [
      '260_p586_bar_tab_lifecycle.sql',
      '261_p587_bar_table_hold_reopen.sql',
      '262_p588_bar_tab_item_splits.sql',
      '263_p589_bar_ticket_void_controls.sql',
      '264_p590_bar_kot_reprint_audit.sql',
      '265_p591_bar_tab_line_edits.sql',
      '266_p592_bar_ticket_approval_requests.sql',
      '267_p593_bar_kot_stations.sql',
      '268_p594_bar_void_wastage_disposition.sql',
      '269_p595_menu_recipes_and_batch_fefo.sql',
      '270_p596_phase_two_acceptance.sql',
      '271_p597_phase_two_substitutions_and_three_way_match.sql',
      '272_p597_razorpay_bar_tab_payments.sql'
    ];
    expect(files.filter((name) => expected.includes(name))).toEqual(expected);
  });

  it('creates menu and recipe inventory tables after the Phase 1 migrations', () => {
    expect(files.indexOf('269_p595_menu_recipes_and_batch_fefo.sql')).toBeGreaterThan(files.indexOf('268_p594_bar_void_wastage_disposition.sql'));
    expect(files.indexOf('270_p596_phase_two_acceptance.sql')).toBeGreaterThan(files.indexOf('269_p595_menu_recipes_and_batch_fefo.sql'));
    expect(files.indexOf('271_p597_phase_two_substitutions_and_three_way_match.sql')).toBeGreaterThan(files.indexOf('270_p596_phase_two_acceptance.sql'));
    expect(files.indexOf('272_p597_razorpay_bar_tab_payments.sql')).toBeGreaterThan(files.indexOf('271_p597_phase_two_substitutions_and_three_way_match.sql'));
  });
});
