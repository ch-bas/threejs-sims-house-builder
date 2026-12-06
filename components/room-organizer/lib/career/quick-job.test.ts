import { describe, expect, it } from 'vitest';
import { layoutReducer } from '../../hooks/layout-reducer';
import { budgetRemaining, isHardBudgetOn } from '../budget';
import { hasCollisions } from '../geometry';
import { parseStoredLayout } from '../schema';
import { commissionBrief } from './commissions';
import { isQuickJobHouse, quickJobAdded, quickJobCommission, quickJobItems, quickJobLayout, quickJobLot, quickJobWalls } from './quick-job';
import type { Commission } from './types';


// The commissions module's real quick brief (#1022).
const QUICK: Commission = quickJobCommission();

describe('the quick job (#1029)', () => {
  it('asks the commissions module for its one quick brief', () => {
    const commission = quickJobCommission();
    expect(commission.seed).toBe(1029);
    expect(commission.level).toBe(1);
    expect(commission.quick).toBe(true);
  });

  it('starts a half-built studio on the lot, with the brief stored and the hard budget on', () => {
    const layout = quickJobLayout(QUICK, 1234);
    expect(layout.width).toBe(6);
    expect(layout.height).toBe(5);
    expect(layout.floors).toHaveLength(1);
    expect(layout.commission).toEqual({ id: QUICK.id, seed: 1029, level: 1, quick: true, startedAt: 1234, brief: commissionBrief(QUICK) });
    // The brief survives a load as stored, not regenerated.
    expect(parseStoredLayout(JSON.parse(JSON.stringify(layout)))?.commission).toEqual(layout.commission);
    expect(isQuickJobHouse(layout)).toBe(true);
    expect(isHardBudgetOn(layout)).toBe(true);
    // What came built is on the house, not on the player's money.
    expect(budgetRemaining(layout)).toBe(QUICK.budget);
    expect(layout.budget?.amount).toBe(QUICK.budget);
  });

  it('selling what came built pays nothing (review #5)', () => {
    const layout = quickJobLayout(QUICK, 1);
    const ids = layout.floors[0]!.items.map((item) => item.id);
    expect(layout.floors[0]!.items.every((item) => item.price === 0)).toBe(true);
    const sold = layoutReducer({ layout, activeFloorIndex: 0 }, { type: 'sellItems', ids });
    expect(sold.layout.floors[0]!.items).toHaveLength(0);
    expect(budgetRemaining(sold.layout)).toBe(QUICK.budget);
  });

  it('half built: a front door, windows, a bed, a bathroom, a table for two, no kitchen or sofa yet', () => {
    const types = quickJobItems(6, 5).map((item) => item.type);
    expect(types).toContain('door');
    expect(types).toContain('bed');
    // Livable but for the wishes: the move-in never refuses it for want of a toilet or a basin.
    expect(types).toContain('toilet');
    expect(types).toContain('bathroom-sink');
    expect(types).not.toContain('stove');
    expect(types).not.toContain('sofa');
  });

  it.each([
    [6, 5],
    [4, 4],
    [8, 6],
    [12, 12],
  ])('nothing in the %ix%i studio collides or leaves the walls', (width, depth) => {
    const items = quickJobItems(width, depth);
    const interiorWalls = quickJobWalls(width, depth);
    for (const item of items) expect(hasCollisions(item, items, width, depth, { interiorWalls }), item.id).toBe(false);
    // The front door keeps clear of where a porch would cut in (|x| ≥ 0.7 + 0.45).
    const door = items.find((item) => item.type === 'door')!;
    expect(Math.abs(door.position!.x)).toBeGreaterThanOrEqual(1.15);
    expect(door.position!.z).toBe(-depth / 2);
  });

  it('falls back to a small studio when the lot is unusable', () => {
    expect(quickJobLot({ ...QUICK, lot: { ...QUICK.lot, width: 40 } })).toEqual({ width: 6, depth: 5 });
    expect(quickJobLot({ ...QUICK, lot: { ...QUICK.lot, depth: Number.NaN } })).toEqual({ width: 6, depth: 5 });
    expect(quickJobLot(QUICK)).toEqual({ width: 6, depth: 5 });
  });

  it('loads through the schema as a valid house', () => {
    const parsed = parseStoredLayout(JSON.parse(JSON.stringify(quickJobLayout(QUICK, 1))));
    expect(parsed).not.toBeNull();
    expect(parsed!.floors[0]!.items).toHaveLength(11);
    expect(parsed!.floors[0]!.interiorWalls).toHaveLength(2);
  });

  it('counts only what the player added', () => {
    const layout = quickJobLayout(QUICK, 1);
    expect(quickJobAdded(layout)).toBe(0);
    const floor = layout.floors[0]!;
    const added = { ...layout, floors: [{ ...floor, items: [...floor.items, { ...floor.items[3]!, id: 'abc123' }] }] };
    expect(quickJobAdded(added)).toBe(1);
    expect(isQuickJobHouse({ ...layout, commission: { ...layout.commission, quick: undefined } } as never)).toBe(false);
  });
});
