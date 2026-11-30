import { describe, expect, it, vi } from 'vitest';
import { layoutReducer } from '../../hooks/layout-reducer';
import { budgetRemaining, isHardBudgetOn } from '../budget';
import { hasCollisions } from '../geometry';
import { parseStoredLayout } from '../schema';
import { isQuickJobHouse, quickJobAdded, quickJobCommission, quickJobItems, quickJobLayout, quickJobLot } from './quick-job';
import type { Commission } from './types';

// The commissions track fills `generateCommission`; the quick job only asks it for its brief.
vi.mock('./commissions', () => ({
  generateCommission: (seed: number, level: number, options: { quick?: true }) => ({ ...QUICK, seed, level, ...(options.quick ? { quick: true } : {}) }),
}));

const QUICK: Commission = {
  id: 'c-1029-1',
  seed: 1029,
  level: 1,
  householdKey: 'solo',
  residents: [{ id: 'r0', nameKey: 'ada', age: 31, traits: ['cook'] }],
  lot: { kind: 'starter', width: 6, depth: 5, floors: 1 },
  budget: 3000,
  fee: 500,
  wishes: ['kitchenWithWorktop', 'readingCorner'],
  quick: true,
};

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
    expect(layout.commission).toEqual({ id: 'c-1029-1', seed: 1029, level: 1, quick: true, startedAt: 1234 });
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

  it('half built: a front door, windows and a bed, no kitchen or seating yet', () => {
    const types = quickJobItems(6, 5).map((item) => item.type);
    expect(types).toContain('door');
    expect(types).toContain('bed');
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
    for (const item of items) expect(hasCollisions(item, items, width, depth), item.id).toBe(false);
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
    expect(parsed!.floors[0]!.items).toHaveLength(5);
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
