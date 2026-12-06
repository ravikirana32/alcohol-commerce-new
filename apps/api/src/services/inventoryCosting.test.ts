import { describe, expect, it, vi } from 'vitest';
import { consumeInventoryCostFifo } from './inventoryCosting.js';

describe('P631 FIFO inventory costing',()=>{
  it('rounds aggregate cost once and balances layer detail cents',async()=>{
    const q=vi.fn()
      .mockResolvedValueOnce({rowCount:0,rows:[]})
      .mockResolvedValueOnce({rowCount:2,rows:[
        {id:'l1',remaining_units:'1',unit_cost:'0.335'},
        {id:'l2',remaining_units:'1',unit_cost:'0.335'}
      ]})
      .mockResolvedValue({rowCount:1,rows:[{id:'ok'}]});
    const client:any={query:q};
    const result=await consumeInventoryCostFifo(client,{organisationId:'org',outletId:'outlet',productId:'product',quantityUnits:2,sourceType:'SALE',sourceId:'sale',movementId:'movement'});
    expect(result).toEqual({coveredUnits:2,extendedCost:0.67,unitCost:0.335,fullyCosted:true});
    const detailCalls=q.mock.calls.filter((c:any[])=>String(c[0]).includes('INSERT INTO inventory_cost_consumptions'));
    expect(detailCalls.map((c:any[])=>c[1][9])).toEqual([0.34,0.33]);
    const event=q.mock.calls.find((c:any[])=>String(c[0]).includes('INSERT INTO inventory_cost_consumption_events'));
    expect(event?.[1][5]).toBe('movement');
  });
  it('returns a prior idempotent event without consuming layers again',async()=>{
    const q=vi.fn().mockResolvedValueOnce({rowCount:1,rows:[{requested_units:'2',covered_units:'2',extended_cost:'4.50',fully_costed:true,movement_id:'movement'}]});
    const result=await consumeInventoryCostFifo({query:q} as any,{organisationId:'org',outletId:'outlet',productId:'product',quantityUnits:2,sourceType:'SALE',sourceId:'sale',movementId:'movement'});
    expect(result).toEqual({coveredUnits:2,extendedCost:4.5,unitCost:2.25,fullyCosted:true});
    expect(q).toHaveBeenCalledTimes(1);
  });
  it('rejects movement identity or payload conflicts on replay',async()=>{
    const q=vi.fn().mockResolvedValueOnce({rowCount:1,rows:[{requested_units:'1',covered_units:'1',extended_cost:'2.00',fully_costed:true,movement_id:'other'}]});
    await expect(consumeInventoryCostFifo({query:q} as any,{organisationId:'org',outletId:'outlet',productId:'product',quantityUnits:1,sourceType:'SALE',sourceId:'sale',movementId:'movement'})).rejects.toThrow('INVENTORY_COST_EVENT_PAYLOAD_CONFLICT');
  });
});
