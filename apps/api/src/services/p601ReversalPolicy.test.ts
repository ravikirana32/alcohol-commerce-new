import { describe, expect, it } from 'vitest';
import { assertMakerChecker, assertReversibleJournal, buildReversalLines } from './p601ReversalPolicy.js';

describe('P601 journal reversal policy',()=>{
 it('allows only posted non-reversal journals',()=>{expect(assertReversibleJournal({status:'POSTED',sourceType:'SALES'})).toBe(true);expect(()=>assertReversibleJournal({status:'DRAFT',sourceType:'SALES'})).toThrow();expect(()=>assertReversibleJournal({status:'POSTED',sourceType:'P601_REVERSAL'})).toThrow();});
 it('requires a different reviewer',()=>{expect(assertMakerChecker('maker','checker')).toBe(true);expect(()=>assertMakerChecker('same','same')).toThrow();});
 it('swaps debit and credit for every line',()=>{expect(buildReversalLines([{accountId:'a',debit:125,credit:0,memo:'cash'},{accountId:'b',debit:0,credit:125,memo:'sales'}])).toEqual([{accountId:'a',debit:0,credit:125,memo:'Reversal: cash'},{accountId:'b',debit:125,credit:0,memo:'Reversal: sales'}]);});
 it('rejects an unbalanced or malformed original',()=>{expect(()=>buildReversalLines([{accountId:'a',debit:100,credit:0},{accountId:'b',debit:0,credit:99}])).toThrow();expect(()=>buildReversalLines([{accountId:'a',debit:100,credit:100},{accountId:'b',debit:0,credit:100}])).toThrow();});
});
