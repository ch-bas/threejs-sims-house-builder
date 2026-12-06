import { describe, expect, it } from 'vitest';
import { measureCpu } from './__testfixtures__/cpu-time';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { FURNITURE_CATALOG } from './constants';
import { planContactShadow } from './contact-shadow';
import { customSetToFurnitureSet } from './custom-sets';
import { furnitureBuildKey } from './furniture-scene';
import { hasCollisions } from './geometry';
import { planDrawOrder } from './plan-order';
import { parseStoredLayout } from './schema';
import {
  FLOOR_HOLD_MS,
  isStackable,
  keepsToFloor,
  pressHold,
  pruneRests,
  remapRests,
  restElevation,
  restingChildren,
  restsAt,
  settleRests,
  snapSpot,
  surfaceAlongRay,
  surfaceLevels,
  surfaceUnder,
  trackHold,
} from './stacking';
import { buildWalkColliders } from './walk-collision';
import type { FurnitureItem } from './types';

const table = makeItem({ id: 'table', type: 'table', name: 'Table', width: 1.5, depth: 0.8, height: 0.75, position: { x: 0, z: 0 } });
const vase = makeItem({ id: 'vase', type: 'vase', name: 'Vase', width: 0.25, depth: 0.25, height: 0.5, position: { x: 0.3, z: 0 } });
const shelf = makeItem({ id: 'shelf', type: 'bookshelf', category: 'storage', name: 'Bookshelf', width: 1, depth: 0.3, height: 2, position: { x: 3, z: 0 } });
const books = makeItem({ id: 'books', type: 'books', category: 'decor', name: 'Books', width: 0.3, depth: 0.2, height: 0.25, position: { x: 3, z: 0 } });

describe('surfaces (#1115)', () => {
  it('reads the table top and every bookshelf board', () => {
    expect(surfaceLevels(table)).toEqual([0.75]);
    // Four boards and no top board: nothing stands on the bare sides at 2 m.
    expect(surfaceLevels(shelf)).toEqual([0.1, 0.6, 1.1, 1.6]);
    expect(surfaceLevels(makeItem({ type: 'window', sillHeight: 0.9 }))).toEqual([0.9]);
    expect(surfaceLevels(makeItem({ type: 'constructor' }))).toEqual([]);
  });

  it('stacks small decor only', () => {
    expect(isStackable(vase)).toBe(true);
    expect(isStackable(table)).toBe(false);
  });

  it('finds the surface under a point, top-down, and keeps a shelf on the same piece', () => {
    expect(surfaceUnder(vase, { x: 0.3, z: 0 }, [table, vase])).toMatchObject({ on: 'table', height: 0.75 });
    expect(surfaceUnder(vase, { x: 2, z: 2 }, [table, vase])).toBeNull();
    expect(surfaceUnder(books, { x: 3, z: 0 }, [shelf, books])).toMatchObject({ on: 'shelf', level: 3, height: 1.6 });
    expect(surfaceUnder(books, { x: 3, z: 0 }, [shelf, books], { keep: { on: 'shelf', level: 1 } })).toMatchObject({ level: 1, height: 0.6 });
  });

  it("won't stand something on a piece too small for it", () => {
    const nightstand = makeItem({ id: 'n', type: 'nightstand', width: 0.4, depth: 0.3, height: 0.6, position: { x: 0, z: 0 } });
    const computer = makeItem({ id: 'c', type: 'computer', width: 0.5, depth: 0.5, height: 0.5 });
    expect(surfaceUnder(computer, { x: 0, z: 0 }, [nightstand])).toBeNull();
  });

  it('picks the shelf the 3D ray meets first', () => {
    // Looking level at the second board from the front (+z), slightly down.
    const ray = { origin: { x: 3, y: 0.7, z: 3 }, direction: { x: 0, y: -0.1 / 3, z: -1 } };
    const length = Math.hypot(ray.direction.y, ray.direction.z);
    const unit = { origin: ray.origin, direction: { x: 0, y: ray.direction.y / length, z: ray.direction.z / length } };
    expect(surfaceAlongRay(books, unit, 0, [shelf, books])).toMatchObject({ on: 'shelf', height: 0.6 });
    // Pointing up never lands anywhere.
    expect(surfaceAlongRay(books, { origin: unit.origin, direction: { x: 0, y: 0.2, z: -1 } }, 0, [shelf])).toBeNull();
  });

  it('keeps Alt, or a touch held still for half a second, on the floor', () => {
    const down = pressHold(100, 100, 0);
    expect(keepsToFloor(true, 'mouse', down)).toBe(true);
    // Still (within the slop) for the whole time: held.
    const still = trackHold(trackHold(down, 102, 101, 200), 103, 99, FLOOR_HOLD_MS + 10);
    expect(keepsToFloor(false, 'touch', still)).toBe(true);
    expect(keepsToFloor(false, 'mouse', still)).toBe(false);
    // A slow drag that only takes long to reach the threshold is not a hold.
    let slow = down;
    for (let t = 100; t <= 900; t += 100) slow = trackHold(slow, 100 + t / 50, 100, t);
    expect(keepsToFloor(false, 'touch', slow)).toBe(false);
    // Still for 500 ms after a first wobble counts.
    const settled = trackHold(trackHold(down, 120, 100, 100), 121, 100, 100 + FLOOR_HOLD_MS);
    expect(settled.held).toBe(true);
  });
});

describe('settleRests (#1115)', () => {
  const resting = { ...vase, restsOn: 'table' };

  it('lifts a resting item to its surface and gives the same array back when nothing changes', () => {
    const items = [table, resting];
    expect(restElevation(resting, items)).toBe(0.75);
    expect(settleRests(items, items)).toBe(items);
  });

  it('carries a child when its parent moves and turns', () => {
    const moved = { ...table, position: { x: 1, z: 1 }, rotation: Math.PI / 2 };
    const after = settleRests([table, resting], [moved, resting]);
    const child = after[1]!;
    expect(child.restsOn).toBe('table');
    expect(child.position!.x).toBeCloseTo(1);
    expect(child.position!.z).toBeCloseTo(0.7);
    expect(child.rotation).toBeCloseTo(Math.PI / 2);
  });

  it('carries a locked child: the lock pins it to its surface', () => {
    const locked = { ...resting, locked: true };
    const moved = { ...table, position: { x: -1, z: 0 } };
    expect(settleRests([table, locked], [moved, locked])[1]!.position).toEqual({ x: -0.7, z: 0 });
  });

  it('drops children to the floor when the parent goes', () => {
    const after = settleRests([table, resting], [resting]);
    expect(after[0]!.restsOn).toBeUndefined();
    expect(after[0]!.position).toEqual(resting.position);
  });

  it('lands a child moved off its parent on the surface under it, or on the floor', () => {
    const counter = makeItem({ id: 'counter', type: 'counter', width: 1.2, depth: 0.6, height: 0.9, position: { x: 3, z: 3 } });
    const onCounter = settleRests([table, counter, resting], [table, counter, { ...resting, position: { x: 3, z: 3 } }])[2]!;
    expect(onCounter.restsOn).toBe('counter');
    const onFloor = settleRests([table, resting], [table, { ...resting, position: { x: 3, z: 3 } }])[1]!;
    expect(onFloor.restsOn).toBeUndefined();
  });

  it('stands a newly added small item over a surface on it, and leaves existing ones alone', () => {
    expect(settleRests([table], [table, vase])[1]!.restsOn).toBe('table');
    const before = [table, vase];
    expect(settleRests(before, [...before])).toEqual(before);
  });

  it('drops a level that would be the top, and a level without a rest', () => {
    expect(settleRests([shelf], [shelf, { ...books, restsOn: 'shelf', restLevel: 3 }])[1]!.restLevel).toBeUndefined();
    expect(settleRests([table], [table, { ...vase, position: { x: 9, z: 9 }, restLevel: 1 }])[1]!.restLevel).toBeUndefined();
  });

  it('settles a full storey in little CPU time', () => {
    const items: FurnitureItem[] = [];
    for (let i = 0; i < 200; i++) {
      items.push({ ...table, id: `t${i}`, position: { x: i * 2, z: 0 } }, { ...vase, id: `v${i}`, restsOn: `t${i}`, position: { x: i * 2, z: 0 } });
    }
    const moved = items.map((item) => (item.type === 'table' ? { ...item, position: { x: item.position!.x, z: 1 } } : item));
    const { result, cpuMs } = measureCpu(() => settleRests(items, moved));
    expect(result[1]!.position!.z).toBe(1);
    expect(cpuMs).toBeLessThan(200);
  });
});

describe('rests across the editor (#1115)', () => {
  const resting = { ...vase, restsOn: 'table' };

  it('never collides with its own surface, and meets others only at its height', () => {
    expect(hasCollisions(resting, [table, resting], 8, 8)).toBe(false);
    const chair = makeItem({ id: 'chair', type: 'chair', width: 0.5, depth: 0.5, height: 0.45, position: { x: 0.3, z: 0 } });
    expect(hasCollisions(resting, [table, resting, chair], 8, 8)).toBe(false);
    const other = { ...vase, id: 'other', restsOn: 'table', position: { x: 0.35, z: 0 } };
    expect(hasCollisions(resting, [table, resting, other], 8, 8)).toBe(true);
  });

  it('draws above its surface on the plan, casts no floor patch, blocks no walker', () => {
    expect(planDrawOrder([resting, table]).map((item) => item.id)).toEqual(['table', 'vase']);
    const layout = makeLayout({ floors: [makeFloor({ items: [table, resting] })] });
    expect(planContactShadow(layout, 0)!.blobs.some((blob) => blob.id === 'vase')).toBe(false);
    expect(buildWalkColliders([table, resting], []).length).toBe(1);
  });

  it('moves the group rather than rebuilding the mesh', () => {
    const base = { collision: false, storeyHeight: 2.6, ghosted: false, peopleModelReady: false };
    expect(furnitureBuildKey({ item: resting, ...base })).toBe(furnitureBuildKey({ item: vase, ...base }));
  });

  it('round-trips a rest through the schema and prunes a dangling one', () => {
    const shelved = { ...books, restsOn: 'shelf', restLevel: 1 };
    const layout = makeLayout({ floors: [makeFloor({ items: [shelf, shelved] })] });
    expect(parseStoredLayout(JSON.parse(JSON.stringify(layout)))).toEqual(layout);
    const dangling = makeLayout({ floors: [makeFloor({ items: [{ ...vase, restsOn: 'gone', restLevel: 2 }] })] });
    const item = parseStoredLayout(JSON.parse(JSON.stringify(dangling)))!.floors[0]!.items[0]!;
    expect('restsOn' in item || 'restLevel' in item).toBe(false);
    expect(parseStoredLayout(JSON.parse(JSON.stringify(makeLayout({ floors: [makeFloor({ items: [{ ...vase, restLevel: -1 }] })] }))))).toBeNull();
  });

  it('prunes and remaps', () => {
    const items = [table, resting];
    expect(pruneRests(items)).toBe(items);
    expect(remapRests([table, resting], [{ ...table, id: 't2' }, { ...resting, id: 'v2' }])[1]!.restsOn).toBe('t2');
    expect(restingChildren(new Set(['table']), items).map((item) => item.id)).toEqual(['vase']);
  });
});

describe('review probes (#1115)', () => {
  const cat = (type: string) => {
    const entry = FURNITURE_CATALOG.find((item) => item.type === type)!;
    const { width, depth, height, color, category, name } = entry;
    return { type, width, depth, height, color, category, name };
  };

  it('stacks small decor only: a standard lamp and a floor plant stay on the floor', () => {
    expect(isStackable(cat('lamp'))).toBe(false);
    expect(isStackable(cat('plant'))).toBe(false);
    expect(isStackable({ ...cat('lamp'), height: 0.45 })).toBe(true);
    expect(isStackable(cat('vase'))).toBe(true);
    const desk = makeItem({ ...cat('desk'), id: 'desk', position: { x: 0, z: -0.3 } });
    const lamp = makeItem({ ...cat('lamp'), id: 'lamp', position: { x: 0.6, z: -0.3 } });
    expect(settleRests([], [desk, lamp])[1]!.restsOn).toBeUndefined();
  });

  it('wants most of the footprint on the surface, not just the centre', () => {
    // Centre 2 cm inside the table's edge: most of the vase hangs off.
    expect(surfaceUnder(vase, { x: 0.73, z: 0 }, [table])).toBeNull();
    expect(surfaceUnder(vase, { x: 0.65, z: 0 }, [table])).toMatchObject({ on: 'table' });
  });

  it("refuses a level the item doesn't fit under, or under the ceiling", () => {
    const tall = { ...vase, id: 'tall', height: 0.5 };
    // A 0.5 m vase doesn't fit between boards 0.4 m apart; on the top board it does, under a normal ceiling.
    expect(restsAt(tall, { x: 3, z: 0 }, shelf, 0)).toBe(false);
    expect(restsAt(tall, { x: 3, z: 0 }, shelf, 3, { storeyHeight: 2.6 })).toBe(true);
    // Under a 2 m storey the top board's 1.6 m + 0.5 m is too tall.
    expect(restsAt(tall, { x: 3, z: 0 }, shelf, 3, { storeyHeight: 2 })).toBe(false);
    expect(surfaceUnder(tall, { x: 3, z: 0 }, [shelf], { room: { storeyHeight: 2 } })).toBeNull();
  });

  it('holds nothing in a cube with a bin, and the cube shelving has its top board', () => {
    const cubes = makeItem({ id: 'cubes', type: 'cube-shelving', width: 1.1, depth: 0.39, height: 1.1, position: { x: 0, z: 0 } });
    const levels = surfaceLevels(cubes);
    expect(levels).toHaveLength(4);
    expect(levels[3]).toBe(1.1);
    // Bottom row, middle cube: books are in it.
    expect(restsAt(books, { x: 0, z: 0 }, cubes, 0)).toBe(false);
    // Middle row, left cube: empty.
    expect(restsAt(books, { x: -0.36, z: 0 }, cubes, 1)).toBe(true);
    expect(restsAt(books, { x: 0, z: 0 }, cubes, 3)).toBe(true);
  });

  it('keeps the ladder shelf to each board and the mantel to its shelf', () => {
    const ladder = makeItem({ id: 'ladder', type: 'ladder-shelf', width: 0.6, depth: 0.4, height: 1.8, position: { x: 0, z: 0 } });
    const small = { ...books, id: 'small', width: 0.12, depth: 0.12, height: 0.15 };
    // The top board is shallow: only near the back.
    expect(restsAt(small, { x: 0, z: -0.12 }, ladder, 3)).toBe(true);
    expect(restsAt(small, { x: 0, z: 0.1 }, ladder, 3)).toBe(false);
    expect(restsAt(small, { x: 0, z: 0.1 }, ladder, 0)).toBe(true);
    const fireplace = makeItem({ id: 'fire', type: 'fireplace', width: 1.5, depth: 0.5, height: 1.1, position: { x: 0, z: 0 } });
    expect(restsAt(small, { x: 0, z: -0.1 }, fireplace, 0)).toBe(true);
    // Out over the hearth, past the mantel's 0.42 m.
    expect(restsAt(small, { x: 0, z: 0.22 }, fireplace, 0)).toBe(false);
  });

  it('holds on a sill only on the real ledge, inside the building', () => {
    const win = makeItem({ ...cat('window'), id: 'w', position: { x: 0, z: -2 }, rotation: 0 });
    const room = { storeyHeight: 2.6, building: { width: 8, height: 4 } };
    // 38 cm into the room is past the ledge.
    expect(surfaceUnder(vase, { x: 0, z: -2 + 0.38 }, [win], { room })).toBeNull();
    expect(surfaceUnder(books, { x: 0, z: -2 + 0.08 }, [win], { room })).toMatchObject({ on: 'w' });
    // On the outside half of the ledge, out over the garden: not with the building known.
    expect(surfaceUnder(books, { x: 0, z: -2 - 0.08 }, [win], { room })).toBeNull();
    // A drag pointing at the outside half is pulled in, whole, onto the inside half.
    const spot = snapSpot(books, { on: 'w', level: 0, height: 0.9, at: { x: 0, z: -2.05 } }, [win], room)!;
    expect(spot.at.z).toBeCloseTo(-2 + 0.1);
  });

  it("snaps a spot on a surface with the drag's own snap, while it still stands there", () => {
    const spot = { on: 'table', level: 0, height: 0.75, at: { x: 0.23, z: 0.04 } };
    expect(snapSpot(vase, spot, [table], {}, () => ({ x: 0.25, z: 0 }))!.at).toEqual({ x: 0.25, z: 0 });
    expect(snapSpot(vase, spot, [table], {}, () => ({ x: 3, z: 3 }))!.at).toEqual(spot.at);
  });

  it('re-homes a child that no longer has room: a resized child, a shrunk bookshelf', () => {
    const shelved = { ...books, restsOn: 'shelf', restLevel: 0 };
    const grown = settleRests([shelf, shelved], [shelf, { ...shelved, height: 0.5 }])[1]!;
    expect(grown.restsOn).toBe('shelf');
    expect(grown.restLevel).toBeUndefined();
    const low = { ...vase, id: 'low', position: { x: 3, z: 0 }, height: 0.3, restsOn: 'shelf', restLevel: 1 };
    const shrunk = { ...shelf, height: 1 };
    const after = settleRests([shelf, low], [shrunk, low])[1]!;
    // Boards 0.2 m apart now: the vase goes up to the top board.
    expect(after.restsOn).toBe('shelf');
    expect(restElevation(after, [shrunk, after])).toBeCloseTo(0.8);
    // Too tall to stand anywhere on it any more: down to the floor.
    expect(settleRests([shelf, shelved], [shelf, { ...shelved, height: 0.59 }], { storeyHeight: 2 })[1]!.restsOn).toBeUndefined();
  });

  it('a vase put down off a table may stand under it, as the tabletop types do', () => {
    expect(hasCollisions({ ...vase, position: { x: 0, z: 0 } }, [table, vase], 10, 10)).toBe(false);
  });

  it('a placed custom set leaves the saved rests behind', () => {
    const set = customSetToFurnitureSet({ id: 's', name: 'S', savedAt: 0, items: [table, { ...vase, restsOn: 'table', restLevel: 0 }] });
    expect('restsOn' in set.items[1]!.snapshot!).toBe(false);
    expect('restLevel' in set.items[1]!.snapshot!).toBe(false);
  });
});
