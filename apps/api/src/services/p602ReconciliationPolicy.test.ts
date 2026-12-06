import { describe, expect, it } from 'vitest';
import { classifySourcePosting } from './p602ReconciliationPolicy.js';
const base={sourcePostingId:'sp-1',sourceType:'SALES',sourceId:'sale-1',journalId:'j-1',journalStatus:'POSTED',debit:100,credit:100};
describe('P602 source-to-journal reconciliation policy',()=>{
 it('accepts a posted balanced journal',()=>expect(classifySourcePosting(base).status).toBe('CLEAN'));
 it('flags missing journals',()=>expect(classifySourcePosting({...base,journalId:null,journalStatus:null}).reasons).toContain('JOURNAL_MISSING'));
 it('flags unposted journals',()=>expect(classifySourcePosting({...base,journalStatus:'DRAFT'}).reasons).toContain('JOURNAL_NOT_POSTED'));
 it('flags one-paisa imbalance',()=>expect(classifySourcePosting({...base,credit:99.99}).reasons).toContain('JOURNAL_UNBALANCED'));
});
