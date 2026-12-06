import type { PoolClient } from 'pg';
import { toInventoryMilliUnits } from './inventoryLedger.js';

export type CostConsumption = { coveredUnits: number; extendedCost: number; unitCost: number | null; fullyCosted: boolean };

/** Consume FIFO layers inside the caller's stock transaction. Never invent cost for uncovered stock. */
export async function consumeInventoryCostFifo(client: PoolClient, input: {
  organisationId: string; outletId: string; productId: string; quantityUnits: number;
  sourceType: string; sourceId: string; movementId?: string | null;
}): Promise<CostConsumption> {
  toInventoryMilliUnits(input.quantityUnits);
  const event = await client.query(
    `SELECT * FROM inventory_cost_consumption_events
      WHERE organisation_id=$1 AND outlet_id=$2 AND product_id=$3 AND source_type=$4 AND source_id=$5`,
    [input.organisationId,input.outletId,input.productId,input.sourceType,input.sourceId]
  );
  if(event.rowCount){
    const e=event.rows[0];
    if(Math.abs(Number(e.requested_units)-input.quantityUnits)>0.0005 || (e.movement_id && input.movementId && e.movement_id!==input.movementId)) throw new Error('INVENTORY_COST_EVENT_PAYLOAD_CONFLICT');
    return {coveredUnits:Number(e.covered_units),extendedCost:Number(e.extended_cost),
      unitCost:Number(e.covered_units)>0?Number(e.extended_cost)/Number(e.covered_units):null,fullyCosted:Boolean(e.fully_costed)};
  }
  let remaining = input.quantityUnits;
  let covered = 0;
  let cost = 0;
  const layers = await client.query(
    `SELECT * FROM inventory_cost_layers WHERE organisation_id=$1 AND outlet_id=$2 AND product_id=$3 AND remaining_units>0
      ORDER BY received_at,id FOR UPDATE`,
    [input.organisationId,input.outletId,input.productId]
  );
  const allocations: Array<{ layer: any; quantity: number; rawCost: number }> = [];
  for (const layer of layers.rows) {
    if (remaining <= 0.0005) break;
    const take = Math.min(remaining,Number(layer.remaining_units));
    if (take <= 0) continue;
    allocations.push({ layer, quantity: take, rawCost: take * Number(layer.unit_cost) });
    covered += take;
    remaining -= take;
  }
  // Round the aggregate once, then distribute cents deterministically so detail rows
  // sum exactly to the event total (no per-layer penny drift).
  const roundedTotal = Math.round(allocations.reduce((sum,a)=>sum+a.rawCost,0)*100)/100;
  let assigned = 0;
  for (let i=0;i<allocations.length;i++) {
    const a=allocations[i];
    const extended = i===allocations.length-1 ? Math.round((roundedTotal-assigned)*100)/100 : Math.round(a.rawCost*100)/100;
    assigned += extended;
    const updated = await client.query(`UPDATE inventory_cost_layers SET remaining_units=remaining_units-$1
      WHERE id=$2 AND organisation_id=$3 AND outlet_id=$4 AND product_id=$5 AND remaining_units >= $1 RETURNING id`,
      [a.quantity,a.layer.id,input.organisationId,input.outletId,input.productId]);
    if (!updated.rowCount) throw Object.assign(new Error('Inventory cost layer changed during FIFO allocation'),{code:'INVENTORY_COST_LAYER_RACE'});
    await client.query(`INSERT INTO inventory_cost_consumptions(organisation_id,outlet_id,product_id,cost_layer_id,movement_id,source_type,source_id,quantity_units,unit_cost,extended_cost)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [input.organisationId,input.outletId,input.productId,a.layer.id,input.movementId??null,input.sourceType,input.sourceId,a.quantity,a.layer.unit_cost,extended]);
  }
  cost = roundedTotal;
  await client.query(`INSERT INTO inventory_cost_consumption_events(organisation_id,outlet_id,product_id,source_type,source_id,movement_id,requested_units,covered_units,extended_cost,fully_costed)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [input.organisationId,input.outletId,input.productId,input.sourceType,input.sourceId,input.movementId??null,input.quantityUnits,covered,cost,remaining<=0.0005]);
  if (remaining > 0.0005) {
    await client.query(`INSERT INTO inventory_cost_exceptions(organisation_id,outlet_id,product_id,source_type,source_id,requested_units,covered_units,reason)
      VALUES($1,$2,$3,$4,$5,$6,$7,'Insufficient FIFO cost-layer coverage; uncovered quantity is not assigned an assumed cost')
      ON CONFLICT DO NOTHING`,
      [input.organisationId,input.outletId,input.productId,input.sourceType,input.sourceId,input.quantityUnits,covered]);
  }
  return { coveredUnits:covered, extendedCost:Math.round(cost*100)/100, unitCost:covered>0?cost/covered:null, fullyCosted:remaining<=0.0005 };
}

export async function addInventoryCostLayer(client: PoolClient,input:{
 organisationId:string;outletId:string;productId:string; sourceType:'GOODS_RECEIPT'|'OPENING'|'RETURN'|'ADJUSTMENT'|'MANUAL_RECEIPT'|'INVENTORY_BATCH'|'STOCK_TRANSFER';
 sourceId:string;sourceLineId:string;quantityUnits:number;unitCost:number;receivedAt?:string;
}) {
 toInventoryMilliUnits(input.quantityUnits);
 if(!Number.isFinite(input.unitCost)||input.unitCost<0||!Number.isFinite(Math.round(input.unitCost*10000))||Math.abs(Math.round(input.unitCost*10000)/10000-input.unitCost)>1e-8) throw new Error('Invalid inventory cost layer');
 const r=await client.query(`INSERT INTO inventory_cost_layers(organisation_id,outlet_id,product_id,source_type,source_id,source_line_id,received_units,remaining_units,unit_cost,received_at)
 VALUES($1,$2,$3,$4,$5,$6,$7,$7,$8,COALESCE($9::timestamptz,NOW()))
 ON CONFLICT(organisation_id,outlet_id,source_type,source_line_id) DO NOTHING RETURNING *`,
 [input.organisationId,input.outletId,input.productId,input.sourceType,input.sourceId,input.sourceLineId,input.quantityUnits,input.unitCost,input.receivedAt??null]);
 return r.rows[0]??null;
}
