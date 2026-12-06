import { describe, expect, it } from 'vitest';
import { measureCpu } from './__testfixtures__/cpu-time';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { planContactShadow } from './contact-shadow';
import { furnitureBuildKey } from './furniture-scene';
import { hasCollisions } from './geometry';
import { planDrawOrder } from './plan-order';
import { parseStoredLayout } from './schema';
import {
  isStackable,
  keepsToFloor,
  pruneRests,
  remapRests,
  restElevation,
  restingChildren,
  settleRests,
  surfaceAlongRay,
  surfaceLevels,
  surfaceUnder,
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
    expect(surfaceLevels(shelf)).toEqual([0.1, 0.6, 1.1, 1.6, 2]);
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
    expect(surfaceUnder(books, { x: 3, z: 0 }, [shelf, books])).toMatchObject({ on: 'shelf', level: 4 });
    expect(surfaceUnder(books, { x: 3, z: 0 }, [shelf, books], { keep: { on: 'shelf', level: 1 } })).toMatchObject({ level: 1, height: 0.6 });
  });

  it("won't stand something on a piece too small for it", () => {
    const nightstand = makeItem({ id: 'n', type: 'nightstand', width: 0.5, depth: 0.4, height: 0.6, position: { x: 0, z: 0 } });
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

  it('keeps a held touch or Alt on the floor', () => {
    expect(keepsToFloor(true, 'mouse', 0)).toBe(true);
    expect(keepsToFloor(false, 'touch', 600)).toBe(true);
    expect(keepsToFloor(false, 'touch', 100)).toBe(false);
    expect(keepsToFloor(false, 'mouse', 900)).toBe(false);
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
    expect(settleRests([shelf], [shelf, { ...books, restsOn: 'shelf', restLevel: 4 }])[1]!.restLevel).toBeUndefined();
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
