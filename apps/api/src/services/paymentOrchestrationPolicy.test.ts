import { describe, expect, it } from 'vitest';
import { canRegisterTender, remainingTenderAmount, validateSettlementItemTotals } from './paymentOrchestrationPolicy.js';

describe('payment orchestration policy', () => {
  it('accepts settlement item totals that exactly reconcile to header', () => {
    expect(validateSettlementItemTotals({grossAmount:100,feeAmount:2,netAmount:98},[
      {providerTransactionId:'pay_1',grossAmount:60,feeAmount:1},
      {providerTransactionId:'pay_2',grossAmount:40,feeAmount:1}
    ]).valid).toBe(true);
  });
  it('rejects settlement batches whose item gross differs from header', () => {
    expect(validateSettlementItemTotals({grossAmount:100,feeAmount:2,netAmount:98},[
      {providerTransactionId:'pay_1',grossAmount:99,feeAmount:2}
    ]).valid).toBe(false);
  });
  it('rejects settlement batches whose item fees differ from header', () => {
    expect(validateSettlementItemTotals({grossAmount:100,feeAmount:2,netAmount:98},[
      {providerTransactionId:'pay_1',grossAmount:100,feeAmount:1}
    ]).valid).toBe(false);
  });
  it('calculates remaining amount after partial tenders', () => {
    expect(remainingTenderAmount(125.5, 40.25)).toBe(85.25);
  });
  it('allows a tender up to the remaining source total', () => {
    expect(canRegisterTender(100, 65, 35)).toBe(true);
  });
  it('rejects over-allocation and non-positive tender amounts', () => {
    expect(canRegisterTender(100, 65, 35.01)).toBe(false);
    expect(canRegisterTender(100, 0, 0)).toBe(false);
  });
});
