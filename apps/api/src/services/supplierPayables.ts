export type PayableInvoice = { totalMinor: number; allocatedMinor: number; dueDate: string | null; invoiceDate: string; status: string };
export function outstandingMinor(invoice: Pick<PayableInvoice,'totalMinor'|'allocatedMinor'>): number {
  if (![invoice.totalMinor,invoice.allocatedMinor].every(Number.isSafeInteger) || invoice.totalMinor < 0 || invoice.allocatedMinor < 0 || invoice.allocatedMinor > invoice.totalMinor) throw new Error('Invalid supplier invoice balance');
  return invoice.totalMinor - invoice.allocatedMinor;
}
export function apAgeingBucket(daysOverdue: number): 'CURRENT'|'DAYS_1_30'|'DAYS_31_60'|'DAYS_61_90'|'DAYS_90_PLUS' {
  if (!Number.isInteger(daysOverdue)) throw new Error('Ageing days must be an integer');
  if (daysOverdue <= 0) return 'CURRENT';
  if (daysOverdue <= 30) return 'DAYS_1_30';
  if (daysOverdue <= 60) return 'DAYS_31_60';
  if (daysOverdue <= 90) return 'DAYS_61_90';
  return 'DAYS_90_PLUS';
}
export function validatePaymentAllocations(paymentMinor: number, allocations: number[]): number {
  if (!Number.isSafeInteger(paymentMinor) || paymentMinor <= 0 || allocations.some(v => !Number.isSafeInteger(v) || v <= 0)) throw new Error('Payment amounts must be positive integer minor units');
  const total = allocations.reduce((sum,v)=>sum+v,0);
  if (!Number.isSafeInteger(total) || total > paymentMinor) throw new Error('Allocations exceed payment amount');
  return paymentMinor-total;
}
