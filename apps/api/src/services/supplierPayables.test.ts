import { describe, expect, it } from 'vitest';
import { apAgeingBucket, outstandingMinor, validatePaymentAllocations } from './supplierPayables.js';

describe('P632 supplier payable calculations',()=>{
 it('calculates invoice outstanding in integer minor units',()=>expect(outstandingMinor({totalMinor:12500,allocatedMinor:5000})).toBe(7500));
 it('rejects overallocated invoice balances',()=>expect(()=>outstandingMinor({totalMinor:100,allocatedMinor:101})).toThrow());
 it('classifies overdue ageing boundaries deterministically',()=>{
  expect(apAgeingBucket(0)).toBe('CURRENT');expect(apAgeingBucket(1)).toBe('DAYS_1_30');
  expect(apAgeingBucket(30)).toBe('DAYS_1_30');expect(apAgeingBucket(31)).toBe('DAYS_31_60');
  expect(apAgeingBucket(61)).toBe('DAYS_61_90');expect(apAgeingBucket(91)).toBe('DAYS_90_PLUS');
 });
 it('supports unallocated supplier advances without exceeding payment',()=>expect(validatePaymentAllocations(10000,[2500,2500])).toBe(5000));
 it('rejects allocations above payment amount',()=>expect(()=>validatePaymentAllocations(100,[80,30])).toThrow());
 it('rejects non-integer minor currency units',()=>expect(()=>validatePaymentAllocations(100.5,[])).toThrow());
});
