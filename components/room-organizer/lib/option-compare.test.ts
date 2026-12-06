import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { optionStats, sharedPlanFit, statDeltas, storeyAt } from './option-compare';

describe('optionStats (#1113)', () => {
  it('counts area over storeys, furniture cost, items and rooms', () => {
    const layout = makeLayout({
      width: 10,
      height: 8,
      floors: [
        makeFloor({
          items: [makeItem({ id: 'a', price: 100 }), makeItem({ id: 'b', price: 50, position: { x: 3, z: 0 } })],
          // One wall across: two rooms.
          interiorWalls: [{ id: 'w', x1: 0, z1: -4, x2: 0, z2: 4 }],
        }),
        makeFloor({ id: 'up', name: 'First Floor' }),
      ],
    });
    const stats = optionStats(layout);
    expect(stats.floorArea).toBe(160);
    expect(stats.cost).toBe(150);
    expect(stats.items).toBe(2);
    expect(stats.rooms).toBe(3);
    expect(stats.scoredRooms).toBe(0);
    expect(stats.averageStars).toBeNull();
  });

  it('takes a corner cut off the area', () => {
    expect(optionStats(makeLayout({ width: 10, height: 8, cutout: { corner: 'ne', width: 2, depth: 3 } })).floorArea).toBe(74);
  });
});

describe('statDeltas', () => {
  it('is right less left, null where a side has none, 0 within rounding', () => {
    const left = { floorArea: 64.1, cost: 100, items: 2, rooms: 1, scoredRooms: 0, averageStars: null };
    const right = { floorArea: 64.1 + 1e-9, cost: 250, items: 1, rooms: 3, scoredRooms: 1, averageStars: 4 };
    expect(statDeltas(left, right)).toEqual([
      { key: 'floorArea', left: 64.1, right: 64.1 + 1e-9, delta: 0 },
      { key: 'cost', left: 100, right: 250, delta: 150 },
      { key: 'items', left: 2, right: 1, delta: -1 },
      { key: 'rooms', left: 1, right: 3, delta: 2 },
      { key: 'averageStars', left: null, right: 4, delta: null },
    ]);
  });
});

describe('sharedPlanFit', () => {
  it('fits both houses in one frame', () => {
    const small = makeLayout({ width: 6, height: 6 });
    const wide = makeLayout({ width: 12, height: 4 });
    const fit = sharedPlanFit(small, small.floors[0]!, wide, wide.floors[0]!);
    expect(fit.bounds).toEqual({ minX: -6, minZ: -3, maxX: 6, maxZ: 3 });
  });

  it('storeyAt falls back to the top storey', () => {
    const layout = makeLayout();
    expect(storeyAt(layout, 3)).toBe(layout.floors[0]);
  });
});
