import { describe, expect, it, vi } from 'vitest';
import { executeGovernedReport, reportEvidenceHash, reportTotals } from './governedReportExecution.js';

describe('governed report execution', () => {
  const input = { organisationId: 'org-a', from: '2026-01-01', to: '2026-01-31', outletId: 'outlet-a' };
  it('executes overview as two server-side tenant-scoped queries', async () => {
    const query = vi.fn().mockResolvedValueOnce({ rows: [{ transactions: 2, gross: '120.00', tax: '20.00' }] }).mockResolvedValueOnce({ rows: [{ transactions: 1, gross: '80.00', tax: '10.00' }] });
    const result = await executeGovernedReport({ query } as any, 'SALES_OVERVIEW', input);
    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[0][1]).toEqual(['org-a','2026-01-01','2026-01-31','outlet-a']);
    expect(result.rows).toHaveLength(2);
    expect(result.basis).toContain('gross POS totals');
  });
  it('limits product report rows and scopes both channels by organisation and outlet', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [{ product_id: 'p1', gross_sales: '10.00' }] });
    const result = await executeGovernedReport({ query } as any, 'TOP_PRODUCTS', input);
    expect(query.mock.calls[0][0]).toContain('LIMIT 500');
    expect(query.mock.calls[0][0]).toContain('s.organisation_id=$1');
    expect(query.mock.calls[0][0]).toContain('t.organisation_id=$1');
    expect(result.rows).toHaveLength(1);
  });
  it('uses posted journals only for finance P&L', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [{ account_type: 'INCOME', debit: '5.00', credit: '25.00' }] });
    const result = await executeGovernedReport({ query } as any, 'FINANCE_PNL', input);
    expect(query.mock.calls[0][0]).toContain("j.status='POSTED'");
    expect(result.rows[0].amount).toBe(20);
    expect(result.basis).toContain('source-to-GL');
  });
  it('hashes report identity, range, outlet and result rows deterministically', () => {
    const rows = [{ gross: '10.00' }];
    expect(reportEvidenceHash('SALES_OVERVIEW', input.from, input.to, input.outletId, rows)).toBe(reportEvidenceHash('SALES_OVERVIEW', input.from, input.to, input.outletId, rows));
    expect(reportEvidenceHash('SALES_OVERVIEW', input.from, input.to, input.outletId, rows)).not.toBe(reportEvidenceHash('SALES_OVERVIEW', input.from, input.to, undefined, rows));
  });
  it('summarizes source rows without claiming accounting totals', () => {
    expect(reportTotals([{ gross: 10, quantity_units: 2 }, { gross_sales: 5, units_sold: 3 }])).toMatchObject({ rowCount: 2, grossSales: 15, quantity: 5, netAccountMovement: 0, sourceRowsOnly: true });
  });
});
