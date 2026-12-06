import {describe,it,expect} from 'vitest';
import {classifySettlementControl} from './p604SettlementControlPolicy.js';
const base={batchId:'b1',gross:100,fee:3,net:97,sourcePostingId:'sp1',journalId:'j1',mappingPresent:true,journalStatus:'POSTED',postedNet:97,postedFee:3,postedGross:100};
describe('P604 settlement-to-GL controls',()=>{
 it('accepts exact settlement journal mapping',()=>expect(classifySettlementControl(base).status).toBe('CLEAN'));
 it('flags missing source posting',()=>expect(classifySettlementControl({...base,sourcePostingId:null}).reasons).toContain('SETTLEMENT_SOURCE_POSTING_MISSING'));
 it('flags missing mapping',()=>expect(classifySettlementControl({...base,mappingPresent:false}).reasons).toContain('SETTLEMENT_ACCOUNT_MAPPING_MISSING'));
 it('flags one-paisa net mismatch',()=>expect(classifySettlementControl({...base,postedNet:96.99}).reasons).toContain('SETTLEMENT_NET_MISMATCH'));
 it('flags fee mismatch',()=>expect(classifySettlementControl({...base,postedFee:2.99}).reasons).toContain('SETTLEMENT_FEE_MISMATCH'));
 it('flags unposted journal',()=>expect(classifySettlementControl({...base,journalStatus:'DRAFT'}).reasons).toContain('SETTLEMENT_JOURNAL_NOT_POSTED'));
});
