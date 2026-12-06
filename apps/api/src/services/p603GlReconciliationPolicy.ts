export type JournalControl = { journalId:string; status:string; debit:number; credit:number; lineCount:number };
export function classifyJournalControl(row:JournalControl) {
 const reasons:string[]=[];
 if(row.status==='POSTED' && row.lineCount===0) reasons.push('POSTED_JOURNAL_WITHOUT_LINES');
 if(row.status==='POSTED' && Math.round(row.debit*100)!==Math.round(row.credit*100)) reasons.push('POSTED_JOURNAL_UNBALANCED');
 if(row.status==='DRAFT') reasons.push('DRAFT_JOURNAL_IN_PERIOD');
 return {journalId:row.journalId,status:reasons.length?'EXCEPTION':'CLEAN',debit:row.debit,credit:row.credit,lineCount:row.lineCount,reasons};
}
export function classifyAccountControl(row:{accountId:string;accountActive:boolean;accountPostable:boolean;debit:number;credit:number}) {
 const reasons:string[]=[];
 if(!row.accountActive) reasons.push('INACTIVE_ACCOUNT_HAS_ACTIVITY');
 if(!row.accountPostable) reasons.push('NON_POSTABLE_ACCOUNT_HAS_ACTIVITY');
 return {...row,status:reasons.length?'EXCEPTION':'CLEAN',reasons};
}
