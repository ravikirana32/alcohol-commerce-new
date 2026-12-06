import { describe, expect, it } from 'vitest';
import { calculatePromotion, type PromotionRule } from './promotionEngine.js';
const now = new Date('2026-11-16T10:00:00.000Z');
const rule: PromotionRule = { code:'SAVE10', discountType:'PERCENT', discountValue:1000, maxDiscountMinor:5000, minSubtotalMinor:10000, startsAt:new Date('2026-11-01T00:00:00Z'), endsAt:new Date('2026-12-01T00:00:00Z'), status:'ACTIVE' };
describe('promotion engine',()=>{
 it('calculates percentage discount in integer minor units',()=>expect(calculatePromotion(rule,[{productId:'p1',quantity:2,unitPriceMinor:5000}],now).discountMinor).toBe(1000));
 it('applies maximum discount cap',()=>expect(calculatePromotion({...rule,discountValue:10000},[{productId:'p1',quantity:2,unitPriceMinor:5000}],now).discountMinor).toBe(5000));
 it('applies fixed discounts in minor units',()=>expect(calculatePromotion({...rule,discountType:'FIXED',discountValue:2500},[{productId:'p1',quantity:1,unitPriceMinor:10000}],now).discountMinor).toBe(2500));
 it('limits eligible products without discounting other lines',()=>{const r={...rule,eligibleProductIds:['p1']};const result=calculatePromotion(r,[{productId:'p1',quantity:1,unitPriceMinor:10000},{productId:'p2',quantity:1,unitPriceMinor:9000}],now);expect(result.subtotalMinor).toBe(19000);expect(result.discountMinor).toBe(1000);});
 it('rejects expired and paused promotions',()=>{expect(()=>calculatePromotion({...rule,endsAt:new Date('2026-11-15T00:00:00Z')},[{productId:'p1',quantity:1,unitPriceMinor:10000}],now)).toThrow(/schedule/);expect(()=>calculatePromotion({...rule,status:'PAUSED'},[{productId:'p1',quantity:1,unitPriceMinor:10000}],now)).toThrow(/active/);});
 it('matches category eligibility as an alternative scope',()=>{const result=calculatePromotion({...rule,eligibleCategoryIds:['c1']},[{productId:'p1',categoryId:'c1',quantity:1,unitPriceMinor:10000},{productId:'p2',categoryId:'c2',quantity:1,unitPriceMinor:10000}],now);expect(result.eligibleSubtotalMinor).toBe(10000);expect(result.discountMinor).toBe(1000);});
 it('evaluates weekdays in the configured outlet timezone',()=>{const mondayUtc=new Date('2026-11-15T20:00:00Z');const r={...rule,daysOfWeek:[1],timezone:'Asia/Kolkata'};expect(calculatePromotion(r,[{productId:'p1',quantity:1,unitPriceMinor:10000}],mondayUtc).discountMinor).toBe(1000);});
 it('rejects minimum spend and channel mismatch',()=>{expect(()=>calculatePromotion(rule,[{productId:'p1',quantity:1,unitPriceMinor:5000}],now)).toThrow(/Minimum/);expect(()=>calculatePromotion({...rule,channel:'BAR_PEG'},[{productId:'p1',quantity:1,unitPriceMinor:10000}],now,'RETAIL')).toThrow(/channel/);});
 it('rejects unsafe precision and exhausted redemption limit',()=>{expect(()=>calculatePromotion(rule,[{productId:'p1',quantity:1.2,unitPriceMinor:10000}],now)).toThrow(/invalid/);expect(()=>calculatePromotion({...rule,maxRedemptions:2,redemptionCount:2},[{productId:'p1',quantity:1,unitPriceMinor:10000}],now)).toThrow(/limit/);});
});
