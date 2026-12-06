import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { routeLength } from './clip-plan';
import { MIN_ROUTE_LENGTH, panoramaStand, roomRoute } from './clip-route';
import type { InteriorWall, Vec2 } from './types';

/** An 8 × 8 m house split in two by a wall along z = 0, with a door in it at x = 2. */
function twoRooms(withDoor: boolean) {
  const wall: InteriorWall = { id: 'w', x1: -4, z1: 0, x2: 4, z2: 0 };
  const door = makeItem({ id: 'door', type: 'door', name: 'Door', position: { x: 2, z: 0 }, width: 0.9, depth: 0.12 });
  return makeLayout({ floors: [makeFloor({ interiorWalls: [wall], items: withDoor ? [door] : [] })] });
}

function crossesAt(route: readonly Vec2[], z: number): number[] {
  const xs: number[] = [];
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1]!;
    const b = route[i]!;
    if ((a.z - z) * (b.z - z) < 0) xs.push(a.x + ((b.x - a.x) * (z - a.z)) / (b.z - a.z));
  }
  return xs;
}

describe('roomRoute', () => {
  it('walks from the front room to the back one through the door', () => {
    const route = roomRoute(twoRooms(true), 0)!;
    expect(route).not.toBeNull();
    // Starts in the front room (+z, the street side), ends in the back one.
    expect(route[0]!.z).toBeGreaterThan(0);
    expect(route[route.length - 1]!.z).toBeLessThan(0);
    // It crosses the wall once, in the doorway.
    const crossings = crossesAt(route, 0);
    expect(crossings).toHaveLength(1);
    expect(Math.abs(crossings[0]! - 2)).toBeLessThan(0.45);
  });

  it('walks across an open plan', () => {
    const route = roomRoute(makeLayout(), 0)!;
    expect(route).not.toBeNull();
    expect(routeLength(route)).toBeGreaterThanOrEqual(MIN_ROUTE_LENGTH);
  });

  it('stays in the first room when no door leads on', () => {
    const route = roomRoute(twoRooms(false), 0);
    // One room reached: no wall crossed.
    if (route) expect(crossesAt(route, 0)).toHaveLength(0);
  });

  it('has nothing to walk on a missing storey or a house too small to stand in', () => {
    expect(roomRoute(makeLayout(), 3)).toBeNull();
    expect(roomRoute(makeLayout({ width: 0.8, height: 0.8 }), 0)).toBeNull();
  });
});

describe('panoramaStand', () => {
  it('stands in the room nearest the point, clear of its walls, never on the partition', () => {
    const layout = twoRooms(true);
    const stand = panoramaStand(layout, 0, -1, 1)!;
    // The front room (z > 0), well inside it.
    expect(stand.z).toBeGreaterThan(1);
    expect(stand.z).toBeLessThan(3.2);
    // The room runs 8 m east-west and 4 m north-south: it faces along x.
    expect(Math.abs(stand.heading.x)).toBeCloseTo(1, 6);
    expect(Math.hypot(stand.heading.x, stand.heading.z)).toBeCloseTo(1, 6);
  });

  it('looks along the room, not through its doorway into the next', () => {
    // A 10 m x 8 m house split across, a door near one end: the diagonal
    // from the most open spot runs out through the doorway.
    const wall: InteriorWall = { id: 'w', x1: -5, z1: 0, x2: 5, z2: 0 };
    const door = makeItem({ id: 'door', type: 'door', name: 'Door', position: { x: 2, z: 0 }, width: 0.9, depth: 0.12 });
    const sofa = makeItem({ id: 'sofa', type: 'sofa', width: 2, depth: 0.9, height: 0.8, position: { x: -2, z: 3 }, rotation: Math.PI });
    const table = makeItem({ id: 'table', type: 'table', width: 1.5, depth: 0.8, height: 0.75, position: { x: 2.5, z: 2.5 } });
    const layout = makeLayout({ width: 10, height: 8, floors: [makeFloor({ interiorWalls: [wall], items: [door, sofa, table] })] });
    const stand = panoramaStand(layout, 0, 0, 2)!;
    expect(stand.z).toBeGreaterThan(0);
    expect(Math.abs(stand.heading.x)).toBeCloseTo(1, 6);
  });

  it('keeps clear of furniture', () => {
    const sofa = makeItem({ id: 'sofa', type: 'sofa', width: 2, depth: 1, height: 0.8, position: { x: 0, z: 0 } });
    const stand = panoramaStand(makeLayout({ floors: [makeFloor({ items: [sofa] })] }), 0, 0, 0)!;
    expect(Math.max(Math.abs(stand.x) - 1, Math.abs(stand.z) - 0.5)).toBeGreaterThan(0.8);
  });

  it('has nowhere to stand on a missing storey', () => {
    expect(panoramaStand(makeLayout(), 4, 0, 0)).toBeNull();
  });
});
