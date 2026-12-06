import { createHash } from 'node:crypto';
import type { Pool } from 'pg';

export const governedReportCodes = ['SALES_OVERVIEW','SALES_TREND','TOP_PRODUCTS','INVENTORY_MOVEMENTS','FINANCE_PNL'] as const;
export type GovernedReportCode = typeof governedReportCodes[number];
export interface GovernedReportInput { organisationId: string; from: string; to: string; outletId?: string | null; }

/** Execute only server-authored, tenant-scoped report definitions. Never accepts client-supplied result rows. */
export async function executeGovernedReport(db: Pick<Pool, 'query'>, code: GovernedReportCode, input: GovernedReportInput): Promise<{ rows: any[]; basis: string }> {
  const v = [input.organisationId, input.from, input.to, input.outletId ?? null];
  if (code === 'SALES_OVERVIEW') {
    const [retail, bar] = await Promise.all([
      db.query(`SELECT COUNT(*)::int transactions, COALESCE(SUM(grand_total),0)::numeric(14,2) gross, COALESCE(SUM(tax_total),0)::numeric(14,2) tax FROM retail_sales WHERE organisation_id=$1 AND status='COMPLETED' AND sold_at >= $2::date AND sold_at < ($3::date + INTERVAL '1 day') AND ($4::uuid IS NULL OR outlet_id=$4)`, v),
      db.query(`SELECT COUNT(*)::int transactions, COALESCE(SUM(grand_total),0)::numeric(14,2) gross, COALESCE(SUM(tax_total),0)::numeric(14,2) tax FROM bar_tickets WHERE organisation_id=$1 AND status='PAID' AND closed_at >= $2::date AND closed_at < ($3::date + INTERVAL '1 day') AND ($4::uuid IS NULL OR outlet_id=$4)`, v)
    ]);
    return { rows: [{ channel: 'RETAIL', ...retail.rows[0] }, { channel: 'BAR', ...bar.rows[0] }], basis: 'Completed retail sales and paid bar tickets; gross POS totals, not accounting revenue.' };
  }
  if (code === 'SALES_TREND') {
    const r = await db.query(`SELECT day, SUM(retail_count)::int retail_transactions, SUM(bar_count)::int bar_transactions, SUM(retail_gross)::numeric(14,2) retail_gross, SUM(bar_gross)::numeric(14,2) bar_gross FROM (SELECT sold_at::date day,COUNT(*) retail_count,0 bar_count,SUM(grand_total) retail_gross,0::numeric bar_gross FROM retail_sales WHERE organisation_id=$1 AND status='COMPLETED' AND sold_at >= $2::date AND sold_at < ($3::date + INTERVAL '1 day') AND ($4::uuid IS NULL OR outlet_id=$4) GROUP BY sold_at::date UNION ALL SELECT closed_at::date day,0 retail_count,COUNT(*) bar_count,0::numeric bar_gross,SUM(grand_total) bar_gross FROM bar_tickets WHERE organisation_id=$1 AND status='PAID' AND closed_at IS NOT NULL AND closed_at >= $2::date AND closed_at < ($3::date + INTERVAL '1 day') AND ($4::uuid IS NULL OR outlet_id=$4) GROUP BY closed_at::date) d GROUP BY day ORDER BY day`, v);
    return { rows: r.rows, basis: 'Daily completed retail and paid bar gross POS totals.' };
  }
  if (code === 'TOP_PRODUCTS') {
    const r = await db.query(`SELECT p.id product_id,p.sku,p.name,SUM(q.units)::numeric(14,3) units_sold,SUM(q.gross)::numeric(14,2) gross_sales FROM products p JOIN (SELECT l.product_id,l.quantity_units units,l.line_total gross FROM retail_sale_lines l JOIN retail_sales s ON s.id=l.sale_id WHERE s.organisation_id=$1 AND s.status='COMPLETED' AND s.sold_at >= $2::date AND s.sold_at < ($3::date + INTERVAL '1 day') AND ($4::uuid IS NULL OR s.outlet_id=$4) UNION ALL SELECT l.product_id,l.quantity units,l.line_total gross FROM bar_ticket_lines l JOIN bar_tickets t ON t.id=l.ticket_id WHERE t.organisation_id=$1 AND t.status='PAID' AND t.closed_at IS NOT NULL AND t.closed_at >= $2::date AND t.closed_at < ($3::date + INTERVAL '1 day') AND ($4::uuid IS NULL OR t.outlet_id=$4)) q ON q.product_id=p.id WHERE p.organisation_id=$1 GROUP BY p.id,p.sku,p.name ORDER BY gross_sales DESC LIMIT 500`, v);
    return { rows: r.rows, basis: 'Product line gross from completed retail sales and paid bar tickets; maximum 500 rows.' };
  }
  if (code === 'INVENTORY_MOVEMENTS') {
    const r = await db.query(`SELECT sm.movement_type,sm.outlet_id,o.name outlet_name,sm.product_id,p.sku,p.name product_name,COUNT(*)::int movement_count,SUM(sm.quantity_units)::numeric(14,3) quantity_units FROM stock_movements sm JOIN products p ON p.id=sm.product_id JOIN outlets o ON o.id=sm.outlet_id AND o.organisation_id=sm.organisation_id WHERE sm.organisation_id=$1 AND sm.created_at >= $2::date AND sm.created_at < ($3::date + INTERVAL '1 day') AND ($4::uuid IS NULL OR sm.outlet_id=$4) GROUP BY sm.movement_type,sm.outlet_id,o.name,sm.product_id,p.sku,p.name ORDER BY sm.movement_type,p.name LIMIT 5000`, v);
    return { rows: r.rows, basis: 'Stock movement ledger quantities; not an inventory valuation report.' };
  }
  const r = await db.query(`SELECT a.id account_id,a.code,a.name,a.account_type,SUM(l.debit)::numeric(14,2) debit,SUM(l.credit)::numeric(14,2) credit FROM finance_accounts a JOIN finance_journal_lines l ON l.account_id=a.id AND l.organisation_id=a.organisation_id JOIN finance_journals j ON j.id=l.journal_id AND j.organisation_id=l.organisation_id WHERE a.organisation_id=$1 AND j.status='POSTED' AND j.journal_date BETWEEN $2::date AND $3::date AND a.account_type IN ('INCOME','EXPENSE') AND ($4::uuid IS NULL OR j.outlet_id=$4) GROUP BY a.id,a.code,a.name,a.account_type ORDER BY a.account_type,a.code`, v);
  const rows = r.rows.map((x: any) => { const debit=Number(x.debit ?? 0), credit=Number(x.credit ?? 0); return { ...x, amount: x.account_type === 'INCOME' ? credit-debit : debit-credit }; });
  return { rows, basis: 'Posted GL journals only; completeness depends on source-to-GL posting and accountant review.' };
}

export function reportEvidenceHash(code: string, from: string, to: string, outletId: string | null | undefined, rows: unknown[]): string {
  return createHash('sha256').update(JSON.stringify({ code, from, to, outletId: outletId ?? null, rows })).digest('hex');
}
export function reportTotals(rows: any[]) {
  return { rowCount: rows.length, grossSales: rows.reduce((n, r) => n + Number(r.gross ?? r.gross_sales ?? r.retail_gross ?? 0) + Number(r.bar_gross ?? 0), 0), quantity: rows.reduce((n, r) => n + Number(r.quantity_units ?? r.units_sold ?? 0), 0), netAccountMovement: rows.reduce((n, r) => n + Number(r.amount ?? 0), 0), sourceRowsOnly: true };
}
