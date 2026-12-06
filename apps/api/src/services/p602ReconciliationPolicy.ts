export type ReconciliationCandidate = {
  sourcePostingId: string;
  sourceType: string;
  sourceId: string;
  journalId: string | null;
  journalStatus: string | null;
  debit: number;
  credit: number;
};

export function classifySourcePosting(row: ReconciliationCandidate) {
  const reasons: string[] = [];
  if (!row.journalId) reasons.push('JOURNAL_MISSING');
  if (row.journalId && row.journalStatus !== 'POSTED') reasons.push('JOURNAL_NOT_POSTED');
  if (row.journalId && Math.round(row.debit * 100) !== Math.round(row.credit * 100)) reasons.push('JOURNAL_UNBALANCED');
  return { sourcePostingId: row.sourcePostingId, sourceType: row.sourceType, sourceId: row.sourceId,
    journalId: row.journalId, debit: row.debit, credit: row.credit,
    status: reasons.length ? 'EXCEPTION' : 'CLEAN', reasons };
}
