import {describe,it,expect} from 'vitest';
import {calculateContiguousSequence,isSafeBatchReplay,mayAutomaticallyResolveConflict} from '../src/services/p640OfflineSyncPolicy.js';
describe('P640 offline sync recovery policy',()=>{
 it('advances only through a contiguous sequence and detects gaps',()=>{expect(calculateContiguousSequence([], [1,2,4])).toEqual({highestContiguous:2,highestObserved:4,gapDetected:true});});
 it('closes a previously observed gap when the missing sequence arrives',()=>{expect(calculateContiguousSequence([1,3],[2])).toEqual({highestContiguous:3,highestObserved:3,gapDetected:false});});
 it('treats replay as safe only for identical tenant, outlet, device and payload',()=>{const a={organisationId:'o',outletId:'l',deviceId:'d',payloadHash:'h'};expect(isSafeBatchReplay(a,a)).toBe(true);expect(isSafeBatchReplay(a,{...a,outletId:'other'})).toBe(false);});
 it('never auto-resolves a conflict',()=>{expect(mayAutomaticallyResolveConflict('SEQUENCE_REUSE')).toBe(false);});
 it('rejects unsafe sequence numbers',()=>{expect(()=>calculateContiguousSequence([], [0])).toThrow();});
});
