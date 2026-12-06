import { describe, expect, it } from 'vitest';
import {
  canTransitionChargeback,
  evaluateBankSettlementMatch,
  requiresChargebackEvidence
} from './p600ReconciliationPolicy.js';

describe('P600 bank settlement matching policy', () => {
  it('matches only exact cents and equal currency', () => {
    expect(evaluateBankSettlementMatch({
      bankAmount: 100.25, settlementNetAmount: 100.25,
      bankCurrency: 'INR', settlementCurrency: 'INR'
    })).toEqual({ matched: true, varianceAmount: 0, currencyMatch: true });
  });

  it('flags even a one-paisa difference as a variance', () => {
    expect(evaluateBankSettlementMatch({
      bankAmount: 100.26, settlementNetAmount: 100.25,
      bankCurrency: 'INR', settlementCurrency: 'INR'
    })).toEqual({ matched: false, varianceAmount: 0.01, currencyMatch: true });
  });

  it('does not match equal amounts in different currencies', () => {
    expect(evaluateBankSettlementMatch({
      bankAmount: 100, settlementNetAmount: 100,
      bankCurrency: 'INR', settlementCurrency: 'USD'
    })).toEqual({ matched: false, varianceAmount: 0, currencyMatch: false });
  });
});

describe('P600 chargeback state machine', () => {
  it('requires evidence submission before winning or losing a case', () => {
    expect(canTransitionChargeback('OPEN', 'WON')).toBe(false);
    expect(canTransitionChargeback('OPEN', 'LOST')).toBe(false);
    expect(canTransitionChargeback('OPEN', 'EVIDENCE_SUBMITTED')).toBe(true);
    expect(canTransitionChargeback('EVIDENCE_SUBMITTED', 'WON')).toBe(true);
    expect(canTransitionChargeback('EVIDENCE_SUBMITTED', 'LOST')).toBe(true);
  });

  it('keeps terminal outcomes immutable', () => {
    expect(canTransitionChargeback('WON', 'CLOSED')).toBe(false);
    expect(canTransitionChargeback('LOST', 'EVIDENCE_SUBMITTED')).toBe(false);
    expect(canTransitionChargeback('CLOSED', 'WON')).toBe(false);
  });

  it('requires evidence for submitted and adjudicated states', () => {
    expect(requiresChargebackEvidence('EVIDENCE_SUBMITTED')).toBe(true);
    expect(requiresChargebackEvidence('WON')).toBe(true);
    expect(requiresChargebackEvidence('LOST')).toBe(true);
    expect(requiresChargebackEvidence('CLOSED')).toBe(false);
  });
});
