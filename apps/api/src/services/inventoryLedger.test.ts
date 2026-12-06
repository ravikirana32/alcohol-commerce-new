import { describe, expect, it } from 'vitest';
import { allocateFefo, applyInventoryDelta, calculateRecipeIngredientConsumption, toInventoryMilliUnits } from './inventoryLedger.js';

describe('P631 inventory ledger primitives',()=>{
  it('accepts exact milli-unit quantities and rejects excess precision',()=>{
    expect(toInventoryMilliUnits(1.125)).toBe(1125);
    expect(()=>toInventoryMilliUnits(1.0001)).toThrow('three decimal places');
    expect(()=>toInventoryMilliUnits(0)).toThrow();
  });
  it('applies signed stock deltas without allowing negative stock by default',()=>{
    expect(applyInventoryDelta(3.5,-1.25)).toBe(2.25);
    expect(()=>applyInventoryDelta(1,-1.001)).toThrow('negative');
    expect(applyInventoryDelta(1,-1.001,true)).toBe(-0.001);
  });
  it('allocates FEFO by expiry, received time and stable id while excluding expired lots',()=>{
    const lots=[
      {id:'later',remainingUnits:2,expiryDate:'2027-01-01',receivedAt:'2026-01-01'},
      {id:'expired',remainingUnits:9,expiryDate:'2026-01-01',receivedAt:'2025-01-01'},
      {id:'first',remainingUnits:1,expiryDate:'2026-12-01',receivedAt:'2026-02-01'},
      {id:'second',remainingUnits:2,expiryDate:'2026-12-01',receivedAt:'2026-03-01'}
    ];
    expect(allocateFefo(lots,2,'2026-11-16')).toEqual([
      {batchId:'first',quantityUnits:1},{batchId:'second',quantityUnits:1}
    ]);
    expect(()=>allocateFefo(lots,20,'2026-11-16')).toThrow('Insufficient');
  });
  it('scales recipe ingredients to milli-unit precision',()=>{
    expect(calculateRecipeIngredientConsumption({ingredientQuantity:0.045,recipeYield:1,soldQuantity:3})).toBe(0.135);
    expect(()=>calculateRecipeIngredientConsumption({ingredientQuantity:1,recipeYield:0,soldQuantity:1})).toThrow();
  });
});
