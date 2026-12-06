import {describe,it,expect} from 'vitest';
import {classifyJournalControl,classifyAccountControl} from './p603GlReconciliationPolicy.js';
describe('P603 GL reconciliation policy',()=>{
 it('accepts a balanced posted journal',()=>expect(classifyJournalControl({journalId:'j',status:'POSTED',debit:10,credit:10,lineCount:2}).status).toBe('CLEAN'));
 it('flags one-paisa imbalance',()=>expect(classifyJournalControl({journalId:'j',status:'POSTED',debit:10,credit:9.99,lineCount:2}).reasons).toContain('POSTED_JOURNAL_UNBALANCED'));
 it('flags draft journals in period',()=>expect(classifyJournalControl({journalId:'j',status:'DRAFT',debit:10,credit:10,lineCount:2}).reasons).toContain('DRAFT_JOURNAL_IN_PERIOD'));
 it('flags posted journal without lines',()=>expect(classifyJournalControl({journalId:'j',status:'POSTED',debit:0,credit:0,lineCount:0}).reasons).toContain('POSTED_JOURNAL_WITHOUT_LINES'));
 it('flags activity on inactive/non-postable accounts',()=>expect(classifyAccountControl({accountId:'a',accountActive:false,accountPostable:false,debit:5,credit:0}).reasons).toEqual(['INACTIVE_ACCOUNT_HAS_ACTIVITY','NON_POSTABLE_ACCOUNT_HAS_ACTIVITY']));
});
