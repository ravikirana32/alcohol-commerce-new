export type ConsentRecord = { purpose: string; granted: boolean; captured_at: string; revoked_at?: string | null };
export function hasCurrentConsent(records: ConsentRecord[], purpose: string): boolean {
  const latest = records.filter((r) => r.purpose === purpose).sort((a,b) => Date.parse(b.captured_at)-Date.parse(a.captured_at))[0];
  return Boolean(latest?.granted && !latest.revoked_at && Number.isFinite(Date.parse(latest.captured_at)));
}
export function consumerDiscoveryAllowed(input: { featureFlag: boolean; discoveryEnabled: boolean; legalReference?: string | null; jurisdictionApproval: boolean }): boolean {
  return input.featureFlag && input.discoveryEnabled && Boolean(input.legalReference?.trim()) && input.jurisdictionApproval;
}
export function canRedeemPoints(balance: number, requested: number): boolean {
  return Number.isSafeInteger(balance) && Number.isSafeInteger(requested) && balance >= 0 && requested > 0 && requested <= balance;
}
