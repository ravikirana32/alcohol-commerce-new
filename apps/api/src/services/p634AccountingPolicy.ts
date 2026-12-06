export type JournalLine = { accountId: string; debitMinor: number; creditMinor: number };
export function validateP634Journal(lines: JournalLine[]) {
  if (!Array.isArray(lines) || lines.length < 2 || lines.length > 100) throw new Error('Journal requires between 2 and 100 lines');
  for (const line of lines) {
    if (!line.accountId || !Number.isSafeInteger(line.debitMinor) || !Number.isSafeInteger(line.creditMinor) || line.debitMinor < 0 || line.creditMinor < 0 || (line.debitMinor > 0 && line.creditMinor > 0)) throw new Error('Invalid journal line');
  }
  const debitMinor = lines.reduce((n, line) => n + line.debitMinor, 0);
  const creditMinor = lines.reduce((n, line) => n + line.creditMinor, 0);
  if (!Number.isSafeInteger(debitMinor) || !Number.isSafeInteger(creditMinor) || debitMinor <= 0 || debitMinor !== creditMinor) throw new Error('Journal is not balanced');
  return { debitMinor, creditMinor, lineCount: lines.length, balanced: true as const };
}
export function evaluatePeriodCloseApproval(input: { requestorId: string; reviewerId: string; periodStatus: string; latestCheckStatus: string; currentEvidenceHash: string; requestedEvidenceHash: string; pendingExceptions: number }) {
  const blockers: string[] = [];
  if (!input.requestorId || !input.reviewerId || input.requestorId === input.reviewerId) blockers.push('INDEPENDENT_REVIEWER_REQUIRED');
  if (input.periodStatus !== 'OPEN') blockers.push('PERIOD_NOT_OPEN');
  if (input.latestCheckStatus !== 'PASS') blockers.push('LATEST_CLOSE_CHECK_NOT_PASS');
  if (!input.currentEvidenceHash || input.currentEvidenceHash !== input.requestedEvidenceHash) blockers.push('CLOSE_EVIDENCE_STALE');
  if (!Number.isSafeInteger(input.pendingExceptions) || input.pendingExceptions !== 0) blockers.push('PENDING_EXCEPTIONS');
  return { approved: blockers.length === 0, blockers };
}
export function assertNonOverlappingPeriods(existing: Array<{ startsOn: string; endsOn: string }>, candidate: { startsOn: string; endsOn: string }) {
  if (candidate.startsOn > candidate.endsOn) throw new Error('Invalid accounting period range');
  const overlaps = existing.some(p => candidate.startsOn <= p.endsOn && candidate.endsOn >= p.startsOn);
  if (overlaps) throw new Error('Accounting periods cannot overlap');
  return true;
}
