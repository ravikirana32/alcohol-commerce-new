export type ChargebackStatus = 'OPEN' | 'EVIDENCE_SUBMITTED' | 'WON' | 'LOST' | 'CLOSED';

const transitions: Record<ChargebackStatus, ReadonlySet<ChargebackStatus>> = {
  OPEN: new Set(['EVIDENCE_SUBMITTED', 'CLOSED']),
  EVIDENCE_SUBMITTED: new Set(['WON', 'LOST', 'CLOSED']),
  WON: new Set(),
  LOST: new Set(),
  CLOSED: new Set()
};

export function canTransitionChargeback(from: string, to: string): boolean {
  return Object.prototype.hasOwnProperty.call(transitions, from)
    && transitions[from as ChargebackStatus].has(to as ChargebackStatus);
}

export function evaluateBankSettlementMatch(input: {
  bankAmount: number;
  settlementNetAmount: number;
  bankCurrency: string;
  settlementCurrency: string;
}): { matched: boolean; varianceAmount: number; currencyMatch: boolean } {
  const currencyMatch = input.bankCurrency.trim().toUpperCase() === input.settlementCurrency.trim().toUpperCase();
  const bankCents = Math.round(input.bankAmount * 100);
  const settlementCents = Math.round(input.settlementNetAmount * 100);
  const varianceCents = Math.abs(bankCents - settlementCents);
  return {
    matched: currencyMatch && varianceCents === 0,
    varianceAmount: varianceCents / 100,
    currencyMatch
  };
}

export function requiresChargebackEvidence(status: string): boolean {
  return status === 'EVIDENCE_SUBMITTED' || status === 'WON' || status === 'LOST';
}
