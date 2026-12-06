export type ReversalJournalLine = { accountId:string; debit:number; credit:number; memo?:string|null };
export function assertReversibleJournal(journal:{status:string;sourceType:string}) {
  if(journal.status!=='POSTED'||journal.sourceType==='P601_REVERSAL') throw new Error('Journal is not reversible');
  return true;
}
export function assertMakerChecker(requestedBy:string, reviewedBy:string) {
  if(!requestedBy||!reviewedBy||requestedBy===reviewedBy) throw new Error('Maker-checker separation required');
  return true;
}
export function buildReversalLines(lines:ReversalJournalLine[]) {
  if(lines.length<2||lines.some(l=>!l.accountId||!Number.isFinite(l.debit)||!Number.isFinite(l.credit)||l.debit<0||l.credit<0||(l.debit>0&&l.credit>0))) throw new Error('Original journal lines are invalid');
  const debit=lines.reduce((n,l)=>n+l.debit,0),credit=lines.reduce((n,l)=>n+l.credit,0);
  if(debit<=0||Math.abs(debit-credit)>0.000001) throw new Error('Original journal is not balanced');
  return lines.map(l=>({accountId:l.accountId,debit:l.credit,credit:l.debit,memo:`Reversal: ${l.memo??''}`.slice(0,300)}));
}
