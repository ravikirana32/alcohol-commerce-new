export interface SettlementItemAmount { providerTransactionId: string; grossAmount: number; feeAmount: number }
export interface SettlementHeaderAmount { grossAmount: number; feeAmount: number; netAmount: number }

/** Uses a one-cent tolerance to align API validation with NUMERIC(14,2) persistence. */
export function validateSettlementItemTotals(header: SettlementHeaderAmount, items: SettlementItemAmount[]): {
  valid: boolean; itemGross: number; itemFees: number; net: number;
} {
  const itemGross = items.reduce((sum, item) => sum + item.grossAmount, 0);
  const itemFees = items.reduce((sum, item) => sum + item.feeAmount, 0);
  const net = header.grossAmount - header.feeAmount;
  return {
    valid: Math.abs(itemGross - header.grossAmount) < 0.01 &&
      Math.abs(itemFees - header.feeAmount) < 0.01 &&
      Math.abs(net - header.netAmount) < 0.01,
    itemGross: Number(itemGross.toFixed(2)),
    itemFees: Number(itemFees.toFixed(2)),
    net: Number(net.toFixed(2))
  };
}

export function remainingTenderAmount(sourceTotal: number, existingAllocations: number): number {
  if (!Number.isFinite(sourceTotal) || !Number.isFinite(existingAllocations) || sourceTotal < 0 || existingAllocations < 0) {
    throw new Error('Invalid tender amount input');
  }
  return Math.max(0, Number((sourceTotal - existingAllocations).toFixed(2)));
}

export function canRegisterTender(sourceTotal: number, existingAllocations: number, requestedAmount: number): boolean {
  if (!Number.isFinite(requestedAmount) || requestedAmount <= 0) return false;
  return requestedAmount <= remainingTenderAmount(sourceTotal, existingAllocations) + 0.001;
}
