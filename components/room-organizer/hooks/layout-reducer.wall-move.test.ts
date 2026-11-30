import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from '../lib/__testfixtures__/fixtures';
import { parseStoredLayout } from '../lib/schema';
import { ENTRANCE_WALL_ID } from '../lib/street';
import { layoutReducer, type LayoutState } from './layout-reducer';
import type { InteriorWall } from '../lib/types';

const partition: InteriorWall = { id: 'p', x1: -2, z1: 0, x2: 2, z2: 0, color: '#123456' };
const door = makeItem({ id: 'd', type: 'door', name: 'Door', width: 0.9, depth: 0.1, position: { x: 0, z: 0 }, rotation: 0, locked: true });

function state(walls: readonly InteriorWall[] = [partition]): LayoutState {
  return {
    layout: makeLayout({ width: 10, height: 8, floors: [makeFloor({ interiorWalls: [...walls], items: [door] })] }),
    activeFloorIndex: 0,
  };
}

const floor = (s: LayoutState) => s.layout.floors[0]!;

describe('updateInteriorWalls (#718)', () => {
  it('moves a wall in one state change, keeps its colour, and carries the door', () => {
    const before = state();
    const after = layoutReducer(before, { type: 'updateInteriorWalls', walls: [{ id: 'p', x1: -2, z1: 1, x2: 2, z2: 1 }] });
    expect(floor(after).interiorWalls?.[0]).toEqual({ ...partition, z1: 1, z2: 1 });
    expect(floor(after).items[0]?.position).toEqual({ x: 0, z: 1 });
    expect(floor(after).items[0]?.locked).toBe(true);
  });

  it.each([
    ['nothing changed', { id: 'p', x1: -2, z1: 0, x2: 2, z2: 0 }],
    ['an unknown wall', { id: 'nope', x1: 0, z1: 1, x2: 2, z2: 1 }],
    ['a NaN end', { id: 'p', x1: Number.NaN, z1: 1, x2: 2, z2: 1 }],
    ['a zero-length wall', { id: 'p', x1: 1, z1: 1, x2: 1, z2: 1 }],
    ['a wall the door no longer fits', { id: 'p', x1: 0, z1: 0, x2: 0.5, z2: 0 }],
  ])('returns the same state for %s', (_name, patch) => {
    const before = state();
    expect(layoutReducer(before, { type: 'updateInteriorWalls', walls: [patch] })).toBe(before);
  });

  it('refuses the porch back wall', () => {
    const back: InteriorWall = { id: ENTRANCE_WALL_ID, x1: -1, z1: 3, x2: 1, z2: 3 };
    const before = state([partition, back]);
    expect(layoutReducer(before, { type: 'updateInteriorWalls', walls: [{ ...back, z1: 2, z2: 2 }] })).toBe(before);
  });
});

describe('removing a wall takes what is on it (#740)', () => {
  const windowOn = makeItem({ id: 'win', type: 'window', name: 'Window', width: 0.8, depth: 0.1, position: { x: -1.2, z: 0 }, rotation: 0, price: 200 });
  const picture = makeItem({ id: 'pic', type: 'painting', name: 'Painting', width: 0.6, depth: 0.05, position: { x: 1.3, z: 0.1 }, rotation: 0, price: 50 });
  const sofa = makeItem({ id: 'sofa', type: 'sofa', name: 'Sofa', width: 2, depth: 0.9, position: { x: 0, z: 2 }, price: 900 });
  const side: InteriorWall = { id: 's', x1: 3, z1: -3, x2: 3, z2: 3 };
  const sideDoor = makeItem({ id: 'sd', type: 'door', name: 'Door', width: 0.9, depth: 0.1, position: { x: 3, z: 1 }, rotation: Math.PI / 2 });
  const shellWindow = makeItem({ id: 'sw', type: 'window', name: 'Window', width: 1, depth: 0.1, position: { x: 0, z: 4 }, rotation: 0 });

  function house(items = [door, windowOn, picture, sofa, sideDoor, shellWindow], walls: InteriorWall[] = [partition, side]): LayoutState {
    return { layout: makeLayout({ width: 10, height: 8, floors: [makeFloor({ interiorWalls: walls, items })] }), activeFloorIndex: 0 };
  }

  const ids = (s: LayoutState) => floor(s).items.map((item) => item.id);

  it('the doors, windows and decor on the wall go with it, locked or not, in one step', () => {
    const after = layoutReducer(house(), { type: 'removeInteriorWall', id: 'p' });
    expect(floor(after).interiorWalls?.map((wall) => wall.id)).toEqual(['s']);
    expect(ids(after)).toEqual(['sofa', 'sd', 'sw']);
    // What stays is untouched.
    expect(floor(after).items[0]).toBe(sofa);
  });

  it('a wall with nothing on it leaves the items as they were', () => {
    const before = house();
    const after = layoutReducer(before, { type: 'removeInteriorWall', id: 'nope' });
    expect(after).toBe(before);
    const bare = house([door, sofa]);
    const gone = layoutReducer(bare, { type: 'removeInteriorWall', id: 's' });
    expect(floor(gone).items).toBe(floor(bare).items);
  });

  it('sells them back under the hard budget', () => {
    const before = house();
    const budgeted = { ...before, layout: { ...before.layout, budget: { writeOff: 0, amount: 8000 } } };
    const after = layoutReducer(budgeted, { type: 'removeInteriorWall', id: 'p' });
    // 20 % of what went (the door has the fixture's price, the window 200, the painting 50).
    const lost = [door, windowOn, picture].reduce((sum, item) => sum + (item.price ?? 0), 0) * 0.2;
    expect(after.layout.budget?.writeOff).toBeCloseTo(lost, 6);
  });

  it('an opening another wall still holds stays', () => {
    const twice: InteriorWall = { id: 'p2', x1: -2, z1: 0, x2: 2, z2: 0 };
    const after = layoutReducer(house([door, sofa], [partition, twice]), { type: 'removeInteriorWall', id: 'p' });
    expect(ids(after)).toEqual(['d', 'sofa']);
  });

  it('clearing the walls takes everything on them, and the porch wall keeps its door', () => {
    const after = layoutReducer(house(), { type: 'clearInteriorWalls' });
    expect(floor(after).interiorWalls).toEqual([]);
    expect(ids(after)).toEqual(['sofa', 'sw']);
    const back: InteriorWall = { id: ENTRANCE_WALL_ID, x1: -1, z1: 3, x2: 1, z2: 3 };
    const porchOnly = house([sofa], [back]);
    expect(layoutReducer(porchOnly, { type: 'clearInteriorWalls' })).toBe(porchOnly);
    expect(layoutReducer(porchOnly, { type: 'removeInteriorWall', id: ENTRANCE_WALL_ID })).toBe(porchOnly);
  });

  it('a save from before still loads as stored, its floating door and all', () => {
    // Removed with an older build: the door stayed where the wall was.
    const stored = house([door, sofa], [side]).layout;
    const loaded = parseStoredLayout(JSON.parse(JSON.stringify(stored)));
    expect(loaded?.floors[0]?.items.map((item) => item.id)).toEqual(['d', 'sofa']);
    expect(loaded?.floors[0]?.items[0]?.position).toEqual(door.position);
  });
});
