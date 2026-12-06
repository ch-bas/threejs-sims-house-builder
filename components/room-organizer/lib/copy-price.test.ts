import { describe, expect, it } from 'vitest';
import { layoutReducer, type LayoutState } from '../hooks/layout-reducer';
import { budgetRemaining, copiesPrice, floorClonePrice } from './budget';
import { quickJobCommission, quickJobItems, quickJobLayout, quickJobWalls } from './career/quick-job';
import { buildPasteItems, clearClipboard, copyToClipboard } from './clipboard';
import { cataloguePriceOf, pricedCopy } from './copy-price';
import { customSetToFurnitureSet } from './custom-sets';
import { buildFurnitureSet } from './furniture-sets';
import { planRoomTransfer, type RoomTransferResult } from './room-transfer';
import { ENTRANCE_DOOR_ID } from './street';
import type { FurnitureItem } from './types';

const QUICK = quickJobCommission();

function quickHouse() {
  return quickJobLayout(QUICK, 1);
}

function quickItem(id: string): FurnitureItem {
  return quickHouse().floors[0]!.items.find((item) => item.id === id)!;
}

describe('copies of free pieces are bought at the catalogue price (#1132)', () => {
  it('prices a free piece from its catalogue entry, and keeps a priced one as it is', () => {
    expect(cataloguePriceOf({ type: 'bed', name: 'Double Bed' })).toBe(800);
    expect(pricedCopy(quickItem('quick-bed')).price).toBe(800);
    expect(pricedCopy(quickItem('quick-door')).price).toBe(320);
    // A renamed piece goes by its type.
    expect(pricedCopy({ ...quickItem('quick-toilet'), name: 'Loo' }).price).toBe(220);
    // A variant's own price stays.
    const priced = { ...quickItem('quick-bed'), price: 950 };
    expect(pricedCopy(priced)).toBe(priced);
    // A type the catalogue doesn't know stays free.
    const unknown = { ...quickItem('quick-bed'), type: 'no-such-thing', name: 'Thing' };
    expect(pricedCopy(unknown)).toBe(unknown);
  });

  it('duplicating the quick job’s bed three times charges three beds', () => {
    let state: LayoutState = { layout: quickHouse(), activeFloorIndex: 0 };
    const before = budgetRemaining(state.layout)!;
    for (let i = 0; i < 3; i++) state = layoutReducer(state, { type: 'duplicateItem', sourceId: 'quick-bed', newId: `copy-${i}` });
    const copies = state.layout.floors[0]!.items.filter((item) => item.id.startsWith('copy-'));
    expect(copies).toHaveLength(3);
    expect(copies.every((item) => item.price === 800)).toBe(true);
    expect(budgetRemaining(state.layout)).toBe(before - 3 * 800);
  });

  it('a copy of the porch door is checked at what it is stored and spent at (review S1)', () => {
    const house = quickHouse();
    const floor = house.floors[0]!;
    const entrance = { ...quickItem('quick-door'), id: ENTRANCE_DOOR_ID, locked: true, price: 0 };
    let state: LayoutState = { layout: { ...house, floors: [{ ...floor, items: [...floor.items.filter((item) => item.id !== 'quick-door'), entrance] }] }, activeFloorIndex: 0 };
    const before = budgetRemaining(state.layout)!;
    const asked = copiesPrice([entrance]);
    state = layoutReducer(state, { type: 'duplicateItem', sourceId: ENTRANCE_DOOR_ID, newId: 'dup-1' });
    const stored = state.layout.floors[0]!.items.find((item) => item.id === 'dup-1')?.price;
    const spent = before - budgetRemaining(state.layout)!;
    expect({ asked, stored, spent }).toEqual({ asked: 320, stored: 320, spent: 320 });
  });

  it('a paste of the quick job’s pieces is charged', () => {
    copyToClipboard([quickItem('quick-bed'), quickItem('quick-toilet')]);
    const pasted = buildPasteItems({ roomWidth: 10, roomDepth: 10, idTag: 't' });
    clearClipboard();
    expect(pasted.map((item) => item.price)).toEqual([800, 220]);
  });

  it('a saved set made of them is charged wherever it is placed', () => {
    const set = customSetToFurnitureSet({
      id: 'custom-1',
      name: 'Free stuff',
      savedAt: 1,
      items: [
        { ...quickItem('quick-bed'), position: { x: 0, z: 0 } },
        { ...quickItem('quick-nightstand'), position: { x: 1.4, z: 0 } },
      ],
    });
    const placed = buildFurnitureSet(set, { idPrefix: 'p' });
    expect(placed.map((item) => item.price)).toEqual([800, 120]);
  });

  it('a room copy of the quick job’s bathroom is charged', () => {
    const house = quickHouse();
    const floor = { ...house.floors[0]!, items: quickJobItems(10, 5), interiorWalls: quickJobWalls(10, 5) };
    const layout = { ...house, width: 10, floors: [floor] };
    const plan = planRoomTransfer(layout, 0, { kind: 'copy', at: { x: 4, z: 2 }, dx: -4, dz: 0, idTag: 'r' });
    expect(plan && !('refusal' in plan)).toBe(true);
    const copies = (plan as RoomTransferResult).floor.items.filter((item) => item.id.includes('-room-r-'));
    expect(copies.map((item) => [item.type, item.price])).toEqual(
      expect.arrayContaining([
        ['toilet', 220],
        ['bathroom-sink', 280],
      ])
    );
  });

  it('cloning a storey prices its free pieces, and the clone costs what the price check said', () => {
    const layout = quickHouse();
    const items = layout.floors[0]!.items;
    const price = floorClonePrice(items);
    expect(price).toBeGreaterThan(0);
    const roomy = { ...layout, budget: { writeOff: 0, amount: 100_000 } };
    const state = layoutReducer({ layout: roomy, activeFloorIndex: 0 }, { type: 'duplicateFloor', sourceIndex: 0, newId: 'f2', idSuffix: 's' });
    expect(state.layout.floors).toHaveLength(2);
    const cloned = state.layout.floors[1]!.items.reduce((sum, item) => sum + (item.price ?? 0), 0);
    expect(cloned).toBe(price);
  });
});
