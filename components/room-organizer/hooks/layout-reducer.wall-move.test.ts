import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from '../lib/__testfixtures__/fixtures';
import { openingTurn, settleWallMountedItem } from '../lib/opening-snap';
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

describe('what is on a wall is told by its lining up with it (#740 review)', () => {
  const A: InteriorWall = { id: 'A', x1: 0, z1: -4, x2: 0, z2: 0 };
  const B: InteriorWall = { id: 'B', x1: -3, z1: -2, x2: 3, z2: -2 };
  const on = (items: ReturnType<typeof makeItem>[], walls: InteriorWall[]): LayoutState => ({
    layout: makeLayout({ width: 10, height: 8, floors: [makeFloor({ interiorWalls: walls, items })] }),
    activeFloorIndex: 0,
  });
  const ids = (s: LayoutState) => floor(s).items.map((item) => item.id);

  it.each([
    [false, 0.15],
    [false, 0.2],
    [true, 0.15],
    [true, 0.2],
    [true, 0.3],
  ])('a camera (bracket %s) on the outer wall %s m from a partition end is the outer wall\'s', (bracket, x) => {
    const cam = makeItem({ id: 'cam', type: 'security-camera', name: 'Camera', width: 0.25, depth: 0.2, rotation: 0, ...(bracket ? { cameraBracket: true } : {}) });
    const placed = { ...cam, ...settleWallMountedItem(cam, { x, z: -3.9 }, 10, 8, [A]) };
    const before = on([placed], [A]);
    expect(ids(layoutReducer(before, { type: 'removeInteriorWall', id: 'A' }))).toEqual(['cam']);
    // Nor does a move of the partition carry it.
    const moved = layoutReducer(before, { type: 'updateInteriorWalls', walls: [{ ...A, x1: 1, x2: 1 }] });
    expect(floor(moved).items[0]).toBe(placed);
  });

  it('a camera on the partition still goes with it, and stays on a wall drawn twice', () => {
    const cam = makeItem({ id: 'cam', type: 'security-camera', name: 'Camera', width: 0.25, depth: 0.2, rotation: Math.PI / 2 });
    const placed = { ...cam, ...settleWallMountedItem(cam, { x: 0.3, z: -2.5 }, 10, 8, [A]) };
    expect(ids(layoutReducer(on([placed], [A]), { type: 'removeInteriorWall', id: 'A' }))).toEqual([]);
    expect(ids(layoutReducer(on([placed], [A, { ...A, id: 'A2' }]), { type: 'removeInteriorWall', id: 'A' }))).toEqual(['cam']);
  });

  it('a door at a crossing belongs to the wall it is turned along', () => {
    const onA = makeItem({ id: 'onA', type: 'door', name: 'Door', width: 0.9, depth: 0.1, position: { x: 0, z: -2 }, rotation: -Math.PI / 2 });
    const onB = makeItem({ id: 'onB', type: 'door', name: 'Door', width: 0.9, depth: 0.1, position: { x: 0, z: -2 }, rotation: 0 });
    for (const walls of [[A, B], [B, A]]) {
      expect(ids(layoutReducer(on([onA, onB], walls), { type: 'removeInteriorWall', id: 'A' }))).toEqual(['onB']);
      expect(ids(layoutReducer(on([onA, onB], walls), { type: 'removeInteriorWall', id: 'B' }))).toEqual(['onA']);
    }
    // A move of A carries its own door, whichever wall was drawn first.
    const slid = layoutReducer(on([onA], [B, A]), { type: 'updateInteriorWalls', walls: [{ ...A, x1: 1, x2: 1 }] });
    expect(floor(slid).items[0]?.position?.x).toBeCloseTo(1, 6);
  });

  it('decor flush in a T-junction goes with its wall, not kept by the wall across it', () => {
    const C: InteriorWall = { id: 'C', x1: 0, z1: -2, x2: 3, z2: -2 };
    for (const dz of [0.17, 0.2, 0.25, 0.3]) {
      const clock = makeItem({ id: 'clk', type: 'wall-clock', name: 'Clock', width: 0.3, depth: 0.05, height: 0.3, position: { x: 0.075, z: -2 + dz }, rotation: Math.PI / 2 });
      expect(ids(layoutReducer(on([clock], [A, C]), { type: 'removeInteriorWall', id: 'A' }))).toEqual([]);
    }
    // One on the wall it faces, drawn twice, stays.
    const pic = makeItem({ id: 'pic', type: 'painting', name: 'Painting', width: 0.6, depth: 0.05, position: { x: 0.08, z: -2.5 }, rotation: Math.PI / 2 });
    expect(ids(layoutReducer(on([pic], [A, { ...A, id: 'A2' }]), { type: 'removeInteriorWall', id: 'A' }))).toEqual(['pic']);
  });
});

describe('an opening off its wall\'s axis still belongs to its wall (#740 review 2)', () => {
  const A: InteriorWall = { id: 'A', x1: 0, z1: -4, x2: 0, z2: 0 };
  const on = (items: ReturnType<typeof makeItem>[], walls: InteriorWall[]): LayoutState => ({
    layout: makeLayout({ width: 10, height: 8, floors: [makeFloor({ interiorWalls: walls, items })] }),
    activeFloorIndex: 0,
  });
  const ids = (s: LayoutState) => floor(s).items.map((item) => item.id);

  it.each([
    ['R 90°', Math.PI / 2],
    ['Shift+R 15°', Math.PI / 12],
    ['Shift+R 30°', Math.PI / 6],
    ['noise 1.1e-3', 1.1e-3],
    ['noise 9e-4', 9e-4],
    ['a whole turn', 2 * Math.PI],
    ['half a turn', -Math.PI],
  ])('a %s turn: it goes with its wall, and rides a move of it', (_label, turn) => {
    for (const type of ['door', 'window'] as const) {
      const opening = makeItem({ id: type, type, name: type, width: 0.9, depth: 0.1, position: { x: 0, z: -2 }, rotation: -Math.PI / 2 + turn });
      expect(ids(layoutReducer(on([opening], [A]), { type: 'removeInteriorWall', id: 'A' }))).toEqual([]);
      const moved = layoutReducer(on([opening], [A]), { type: 'updateInteriorWalls', walls: [{ ...A, x1: 1, x2: 1 }] });
      expect(floor(moved).items[0]?.position?.x).toBeCloseTo(1, 6);
    }
  });

  it('a door on a diagonal wall with its rotation rounded, as in an old save, goes with it', () => {
    const D: InteriorWall = { id: 'D', x1: -3, z1: -3, x2: 2, z2: 1 };
    const base = makeItem({ id: 'dd', type: 'door', name: 'Door', width: 0.9, depth: 0.1, rotation: 0 });
    const settled = { ...base, ...settleWallMountedItem(base, { x: -0.5, z: -1 }, 10, 8, [D]) };
    for (const rotation of [settled.rotation!, Math.round(settled.rotation! * 100) / 100, Math.round((settled.rotation! * 180) / Math.PI) * (Math.PI / 180)]) {
      const s = on([{ ...settled, rotation }], [D]);
      expect(ids(layoutReducer(s, { type: 'removeInteriorWall', id: 'D' }))).toEqual([]);
      const moved = layoutReducer(s, { type: 'updateInteriorWalls', walls: [{ ...D, x1: -2, x2: 3 }] });
      expect(floor(moved).items[0]?.position?.x).toBeCloseTo(0.5, 6);
    }
  });

  it('a flush camera of an old save, turned off its wall and with no wall stored, goes with it', () => {
    const cam = makeItem({ id: 'cam', type: 'security-camera', name: 'Camera', width: 0.25, depth: 0.2, rotation: 0.3, position: { x: 0.12, z: -2 } });
    expect(ids(layoutReducer(on([cam], [A]), { type: 'removeInteriorWall', id: 'A' }))).toEqual([]);
  });

  it('the lined-up rule holds inside the axis tolerance only', () => {
    // At a crossing the door turned along A by 9e-4 is A's; at 1.1e-3 it is off every axis, so the nearest wall holds it.
    const B: InteriorWall = { id: 'B', x1: -3, z1: -2, x2: 3, z2: -2 };
    const near = makeItem({ id: 'near', type: 'door', name: 'Door', width: 0.9, depth: 0.1, position: { x: 0, z: -2 }, rotation: -Math.PI / 2 + 9e-4 });
    expect(ids(layoutReducer(on([near], [B, A]), { type: 'removeInteriorWall', id: 'B' }))).toEqual(['near']);
    expect(ids(layoutReducer(on([near], [B, A]), { type: 'removeInteriorWall', id: 'A' }))).toEqual([]);
    const off = { ...near, id: 'off', rotation: -Math.PI / 2 + 1.1e-3 };
    // Off every axis: whichever wall goes, the other still holds it on the spot, as before the rule.
    expect(ids(layoutReducer(on([off], [B, A]), { type: 'removeInteriorWall', id: 'B' }))).toEqual(['off']);
    expect(ids(layoutReducer(on([off], [B, A]), { type: 'removeInteriorWall', id: 'A' }))).toEqual(['off']);
  });

  it('a door lined up with its wall needs a lined-up wall to stay: the wall across it at a crossing is none', () => {
    const B: InteriorWall = { id: 'B', x1: -3, z1: -2, x2: 3, z2: -2 };
    const door = makeItem({ id: 'onA', type: 'door', name: 'Door', width: 0.9, depth: 0.1, position: { x: 0, z: -2 }, rotation: -Math.PI / 2 });
    // B holds the spot just as close, but across the door.
    expect(ids(layoutReducer(on([door], [A, B]), { type: 'removeInteriorWall', id: 'A' }))).toEqual([]);
  });
});

describe('R and Shift+R keep a door or window on its wall (#740 review 2)', () => {
  const A: InteriorWall = { id: 'A', x1: 0, z1: -4, x2: 0, z2: 0 };
  const opening = makeItem({ id: 'o', type: 'door', name: 'Door', width: 0.9, depth: 0.1, position: { x: 0, z: -2 }, rotation: -Math.PI / 2 });
  const base: LayoutState = { layout: makeLayout({ width: 10, height: 8, floors: [makeFloor({ interiorWalls: [A], items: [opening] })] }), activeFloorIndex: 0 };

  it('a turn across the wall settles back on its axis; turned round it stays turned', () => {
    for (const rotation of [0, Math.PI / 12, 1.1e-3 - Math.PI / 2]) {
      const after = layoutReducer(base, { type: 'setRotation', id: 'o', rotation });
      const item = floor(after).items[0]!;
      expect(Math.abs(Math.sin(item.rotation! + Math.PI / 2))).toBeLessThan(1e-9);
      expect(item.position).toEqual({ x: 0, z: -2 });
    }
    const round = floor(layoutReducer(base, { type: 'setRotation', id: 'o', rotation: Math.PI / 2 })).items[0]!;
    expect(round.rotation).toBeCloseTo(Math.PI / 2, 9);
  });

  it('rotateItem leaves no opening off its wall either', () => {
    const after = floor(layoutReducer(base, { type: 'rotateItem', id: 'o' })).items[0]!;
    expect(Math.abs(Math.sin(after.rotation! + Math.PI / 2))).toBeLessThan(1e-9);
  });

  it('a camera keeps the raw channel its handlers reseat after', () => {
    const cam = makeItem({ id: 'c', type: 'security-camera', name: 'Camera', width: 0.25, depth: 0.2, position: { x: 0.2, z: -2 }, rotation: Math.PI / 2, cameraBracket: true });
    const s: LayoutState = { layout: makeLayout({ width: 10, height: 8, floors: [makeFloor({ interiorWalls: [A], items: [cam] })] }), activeFloorIndex: 0 };
    expect(floor(layoutReducer(s, { type: 'setRotation', id: 'c', rotation: 0.4 })).items[0]?.rotation).toBe(0.4);
  });
});

describe('at a crossing, the wall an opening is lined up with keeps it (#740 review 3)', () => {
  const A: InteriorWall = { id: 'A', x1: 0, z1: -4, x2: 0, z2: 0 };
  const B: InteriorWall = { id: 'B', x1: -3, z1: -2, x2: 3, z2: -2 };
  const onA = makeItem({ id: 'onA', type: 'door', name: 'Door', width: 0.9, depth: 0.1, position: { x: 0, z: -2 }, rotation: -Math.PI / 2 });
  const onB = makeItem({ id: 'onB', type: 'door', name: 'Door', width: 0.9, depth: 0.1, position: { x: 0, z: -2 }, rotation: 0 });
  const axisOf = (rotation: number) => Math.abs(Math.sin(rotation));

  it.each([
    ['A then B', [A, B]],
    ['B then A', [B, A]],
  ])('R turns each round on its own wall, %s', (_order, walls) => {
    for (const door of [onA, onB]) {
      const s: LayoutState = { layout: makeLayout({ width: 10, height: 8, floors: [makeFloor({ interiorWalls: walls, items: [door] })] }), activeFloorIndex: 0 };
      const turned = floor(layoutReducer(s, { type: 'setRotation', id: door.id, rotation: door.rotation! + Math.PI })).items[0]!;
      expect(turned.position).toEqual({ x: 0, z: -2 });
      expect(axisOf(turned.rotation!)).toBeCloseTo(axisOf(door.rotation!), 9);
      expect(turned.rotation).toBeCloseTo(door.rotation! + Math.PI, 9);
    }
  });

  it('a drop on the crossing keeps the wall it is lined up with, in either order', () => {
    for (const walls of [[A, B], [B, A]]) {
      expect(settleWallMountedItem(onA, { x: 0, z: -2 }, 10, 8, walls)?.rotation).toBeUndefined();
      expect(settleWallMountedItem(onB, { x: 0, z: -2 }, 10, 8, walls)?.rotation).toBeUndefined();
    }
  });

  it('a typed angle: the door\'s own, turned round within half a degree, or none', () => {
    const r = -0.6747409422235527;
    expect(openingTurn(r, r + 0.005)).toBe(r);
    expect(openingTurn(r, (141 * Math.PI) / 180)).toBeCloseTo(r + Math.PI, 12);
    expect(openingTurn(0, Math.PI / 4)).toBeNull();
    expect(openingTurn(0, Math.PI / 2)).toBeNull();
  });
});
