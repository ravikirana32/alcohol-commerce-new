export type SettlementControlInput={batchId:string;gross:number;fee:number;net:number;sourcePostingId:string|null;journalId:string|null;mappingPresent:boolean;journalStatus:string|null;postedNet:number;postedFee:number;postedGross:number};
export function classifySettlementControl(x:SettlementControlInput){
 const reasons:string[]=[];
 if(!x.mappingPresent)reasons.push('SETTLEMENT_ACCOUNT_MAPPING_MISSING');
 if(!x.sourcePostingId)reasons.push('SETTLEMENT_SOURCE_POSTING_MISSING');
 if(x.sourcePostingId&&!x.journalId)reasons.push('SETTLEMENT_JOURNAL_MISSING');
 if(x.journalId&&x.journalStatus!=='POSTED')reasons.push('SETTLEMENT_JOURNAL_NOT_POSTED');
 if(x.journalId&&Math.round(x.net*100)!==Math.round(x.postedNet*100))reasons.push('SETTLEMENT_NET_MISMATCH');
 if(x.journalId&&Math.round(x.fee*100)!==Math.round(x.postedFee*100))reasons.push('SETTLEMENT_FEE_MISMATCH');
 if(x.journalId&&Math.round(x.gross*100)!==Math.round(x.postedGross*100))reasons.push('SETTLEMENT_GROSS_MISMATCH');
 return {batchId:x.batchId,status:reasons.length?'EXCEPTION':'CLEAN',reasons};
}
