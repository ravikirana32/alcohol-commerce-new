/** P631: deterministic inventory quantity and FEFO allocation primitives. */
export const INVENTORY_UNIT_SCALE = 1000;

export function toInventoryMilliUnits(quantity: number): number {
  if (!Number.isFinite(quantity) || quantity <= 0) throw new Error('Inventory quantity must be positive and finite');
  const milli = Math.round(quantity * INVENTORY_UNIT_SCALE);
  if (!Number.isSafeInteger(milli) || milli <= 0 || Math.abs(milli / INVENTORY_UNIT_SCALE - quantity) > 1e-8) {
    throw new Error('Inventory quantity supports at most three decimal places');
  }
  return milli;
}

export function applyInventoryDelta(current: number, delta: number, allowNegative = false): number {
  if (!Number.isFinite(current) || !Number.isFinite(delta) || current < 0) throw new Error('Invalid inventory balance');
  const currentMilli = Math.round(current * INVENTORY_UNIT_SCALE);
  const deltaMilli = Math.round(delta * INVENTORY_UNIT_SCALE);
  if (Math.abs(currentMilli / INVENTORY_UNIT_SCALE - current) > 1e-8 || Math.abs(deltaMilli / INVENTORY_UNIT_SCALE - delta) > 1e-8) {
    throw new Error('Inventory quantity supports at most three decimal places');
  }
  const next = currentMilli + deltaMilli;
  if (!Number.isSafeInteger(next) || (!allowNegative && next < 0)) throw new Error('Inventory movement would create a negative or unsafe balance');
  return next / INVENTORY_UNIT_SCALE;
}

export type FefoBatch = { id: string; remainingUnits: number; expiryDate: string | null; receivedAt: string };
export function allocateFefo(batches: FefoBatch[], requestedUnits: number, asOfDate: string): Array<{ batchId: string; quantityUnits: number }> {
  const requested = toInventoryMilliUnits(requestedUnits);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOfDate)) throw new Error('Invalid FEFO as-of date');
  const eligible = batches.filter(b => b.remainingUnits > 0 && (!b.expiryDate || b.expiryDate >= asOfDate))
    .slice().sort((a,b) => {
      if (a.expiryDate === null && b.expiryDate !== null) return 1;
      if (b.expiryDate === null && a.expiryDate !== null) return -1;
      return (a.expiryDate ?? '').localeCompare(b.expiryDate ?? '') || a.receivedAt.localeCompare(b.receivedAt) || a.id.localeCompare(b.id);
    });
  let remaining = requested;
  const allocations: Array<{ batchId: string; quantityUnits: number }> = [];
  for (const batch of eligible) {
    const available = toInventoryMilliUnits(batch.remainingUnits);
    const take = Math.min(remaining, available);
    if (take > 0) allocations.push({ batchId: batch.id, quantityUnits: take / INVENTORY_UNIT_SCALE });
    remaining -= take;
    if (remaining === 0) break;
  }
  if (remaining > 0) throw Object.assign(new Error('Insufficient non-expired batch stock'), { code: 'INVENTORY_BATCH_INSUFFICIENT' });
  return allocations;
}

export function calculateRecipeIngredientConsumption(input: { ingredientQuantity: number; recipeYield: number; soldQuantity: number }): number {
  const { ingredientQuantity, recipeYield, soldQuantity } = input;
  const result = ingredientQuantity * soldQuantity / recipeYield;
  if (![ingredientQuantity, recipeYield, soldQuantity, result].every(Number.isFinite) || ingredientQuantity <= 0 || recipeYield <= 0 || soldQuantity <= 0 || result <= 0) {
    throw new Error('Invalid recipe consumption quantities');
  }
  const milli = Math.round(result * INVENTORY_UNIT_SCALE);
  if (!Number.isSafeInteger(milli) || milli <= 0) throw new Error('Recipe consumption is below inventory precision');
  return milli / INVENTORY_UNIT_SCALE;
}
