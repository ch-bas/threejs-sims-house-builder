import { describe, expect, it } from 'vitest';
import { measureCpu } from './__testfixtures__/cpu-time';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { floorKeepOut } from './floor-keep-out';
import { parseStoredLayout } from './schema';
import {
  DEFAULT_RATES,
  houseTakeoff,
  measureFacades,
  measureRooms,
  repairTakeoffRates,
  resolveRates,
  withTakeoffRates,
} from './takeoff';
import type { FurnitureItem, InteriorWall } from './types';

const partition = (extra: Partial<InteriorWall> = {}): InteriorWall => ({ id: 'w1', x1: 0, z1: -4, x2: 0, z2: 4, ...extra });

const door = (id: string, x: number, z: number, rotation = 0): FurnitureItem =>
  makeItem({ id, type: 'door', name: 'Door', width: 0.9, depth: 0.12, height: 2.05, position: { x, z }, rotation });

const window1 = (id: string, x: number, z: number): FurnitureItem =>
  makeItem({ id, type: 'window', name: 'Window', width: 1.2, depth: 0.12, height: 1.2, position: { x, z } });

describe('measureRooms (#1105)', () => {
  it('measures a storey without partitions as one room', () => {
    const [room, ...rest] = measureRooms(makeLayout());
    expect(rest).toEqual([]);
    expect(room!.wholeFloor).toBe(true);
    expect(room!.floorArea).toBeCloseTo(64);
    // Four 8 m walls, 3 m high.
    expect(room!.wallAreas.paint).toBeCloseTo(96);
    expect(room!.skirting).toBeCloseTo(32);
    expect(room!.floorMaterial).toBe('plainFloor');
  });

  it('gives each side of a partition to its own room, with its own pattern', () => {
    const layout = makeLayout({ floors: [makeFloor({ interiorWalls: [partition({ pattern: 'tile', patternB: 'solid' })] })] });
    const rooms = measureRooms(layout);
    expect(rooms).toHaveLength(2);
    for (const room of rooms) {
      expect(room.floorArea).toBeCloseTo(32);
      expect(room.skirting).toBeCloseTo(24);
    }
    // Side 'a' is the wall's left going north to south: (-dz, dx) = (-8, 0), the west room.
    const west = rooms.find((room) => (room.wallAreas.wallTiles ?? 0) > 0)!;
    expect(west.wallAreas.wallTiles).toBeCloseTo(24);
    expect(west.wallAreas.paint).toBeCloseTo(48);
    const east = rooms.find((room) => room !== west)!;
    expect(east.wallAreas.paint).toBeCloseTo(72);
    expect(east.wallAreas.wallTiles).toBeUndefined();
  });

  it('takes a door in a partition off both rooms, and off the skirting', () => {
    const layout = makeLayout({
      floors: [makeFloor({ interiorWalls: [partition()], items: [door('d1', 0, 0, Math.PI / 2)] })],
    });
    for (const room of measureRooms(layout)) {
      expect(room.wallAreas.paint).toBeCloseTo(72 - 0.9 * 2.05);
      expect(room.skirting).toBeCloseTo(24 - 0.9);
    }
  });

  it('takes a window off the wall but not the skirting, and off the outside too', () => {
    const layout = makeLayout({ floors: [makeFloor({ items: [window1('w', -2, -4)] })] });
    const [room] = measureRooms(layout);
    expect(room!.wallAreas.paint).toBeCloseTo(96 - 1.44);
    expect(room!.skirting).toBeCloseTo(32);
    const [facade] = measureFacades(layout);
    expect(facade!.area).toBeCloseTo(96 - 1.44);
  });

  it('follows the L: the cut corner is neither floor nor wall', () => {
    const layout = makeLayout({ cutout: { corner: 'ne', width: 3, depth: 3 } });
    const [room] = measureRooms(layout);
    expect(room!.floorArea).toBeCloseTo(64 - 9);
    // The perimeter of an L is its bounding box's.
    expect(room!.skirting).toBeCloseTo(32);
  });

  it('leaves the stairwell out of the floor above, with no skirting round it', () => {
    const stairs = makeItem({ id: 's', type: 'stairs', name: 'Stairs', width: 1.2, depth: 2.4, height: 3, position: { x: 0, z: 0 } });
    const layout = makeLayout({ floors: [makeFloor({ items: [stairs] }), makeFloor({ id: 'up', name: 'First Floor' })] });
    const hole = floorKeepOut(layout, 1)
      .filter((rect) => rect.hole === true)
      .reduce((sum, rect) => sum + (rect.x1 - rect.x0) * (rect.z1 - rect.z0), 0);
    expect(hole).toBeGreaterThan(0);
    const upstairs = measureRooms(layout).filter((room) => room.floorIndex === 1);
    expect(upstairs).toHaveLength(1);
    expect(upstairs[0]!.floorArea).toBeCloseTo(64 - hole);
    expect(upstairs[0]!.skirting).toBeCloseTo(32);
    expect(upstairs[0]!.wallAreas.paint).toBeCloseTo(96);
  });

  it('names a room after the zone over it and takes the zone floor finish', () => {
    const layout = makeLayout({
      floors: [
        makeFloor({
          floorPattern: 'wood',
          interiorWalls: [partition()],
          zones: [{ id: 'z', name: 'Kitchen', color: '#fff', x: 0.2, z: -3.8, w: 3.6, d: 7.6, floorPattern: 'tile' }],
        }),
      ],
    });
    const rooms = measureRooms(layout);
    const kitchen = rooms.find((room) => room.zoneName === 'Kitchen');
    expect(kitchen?.floorMaterial).toBe('floorTiles');
    expect(rooms.find((room) => room !== kitchen)?.floorMaterial).toBe('woodFloor');
  });

  it('measures a storey of many walls quickly', () => {
    const walls: InteriorWall[] = [];
    for (let i = 1; i < 8; i++) {
      walls.push({ id: `x${i}`, x1: -4 + i, z1: -4, x2: -4 + i, z2: 4 });
      walls.push({ id: `z${i}`, x1: -4, z1: -4 + i, x2: 4, z2: -4 + i });
    }
    const layout = makeLayout({ floors: [makeFloor({ interiorWalls: walls })] });
    const { result: rooms, cpuMs } = measureCpu(() => houseTakeoff(layout).rooms.length);
    expect(rooms).toBe(64);
    expect(cpuMs).toBeLessThan(2000);
  }, 30_000);
});

describe('measureFacades', () => {
  it('has no outside on a party wall and nothing to paint in brick', () => {
    const layout = makeLayout({ neighbours: { west: true }, floors: [makeFloor({ facade: { pattern: 'brick' } })] });
    const [facade] = measureFacades(layout);
    expect(facade!.area).toBeCloseTo(72);
    expect(facade!.finish).toBeNull();
    expect(houseTakeoff(layout).lines.some((line) => line.surface === 'outside')).toBe(false);
  });
});

describe('houseTakeoff', () => {
  it('prices every line at the rates and totals them', () => {
    const layout = makeLayout();
    const takeoff = houseTakeoff(layout);
    const paint = takeoff.lines.find((line) => line.surface === 'walls' && line.material === 'paint')!;
    expect(paint.measured).toBeCloseTo(96);
    expect(paint.quantity).toBeCloseTo((96 * DEFAULT_RATES.coats) / DEFAULT_RATES.coverage);
    expect(paint.unit).toBe('L');
    const floor = takeoff.lines.find((line) => line.surface === 'floor')!;
    expect(floor.quantity).toBeCloseTo(64 * 1.1);
    const skirting = takeoff.lines.find((line) => line.surface === 'skirting')!;
    expect(skirting.quantity).toBeCloseTo(32);
    expect(takeoff.lines.find((line) => line.surface === 'outside')?.material).toBe('paint');
    expect(takeoff.total).toBeCloseTo(takeoff.lines.reduce((sum, line) => sum + line.cost, 0), 2);

    const cheaper = houseTakeoff(withTakeoffRates(layout, { coats: 1, waste: 0, prices: { plainFloor: 10 } }));
    const floorAfter = cheaper.lines.find((line) => line.surface === 'floor')!;
    expect(floorAfter.quantity).toBeCloseTo(64);
    expect(floorAfter.cost).toBeCloseTo(640);
    expect(cheaper.lines.find((line) => line.surface === 'walls')!.quantity).toBeCloseTo(9.6);
  });
});

describe('rates', () => {
  it('clamps an edit, stores defaults as nothing and keeps identity on a no-op', () => {
    const layout = makeLayout();
    expect(withTakeoffRates(layout, { coats: DEFAULT_RATES.coats })).toBe(layout);
    expect(withTakeoffRates(layout, null)).toBe(layout);
    const edited = withTakeoffRates(layout, { waste: 400, coverage: 8, prices: { paint: -5 } });
    expect(edited.takeoff).toEqual({ coverage: 8, waste: 50, prices: { paint: 0 } });
    expect(withTakeoffRates(edited, { coverage: 8 })).toBe(edited);
    const back = withTakeoffRates(edited, { coverage: null, waste: null, prices: { paint: null } });
    expect(back.takeoff).toBeUndefined();
    expect(resolveRates(edited.takeoff).prices.carpet).toBe(DEFAULT_RATES.prices.carpet);
  });

  it('repairs stored rates field by field', () => {
    expect(repairTakeoffRates('x')).toBeUndefined();
    expect(repairTakeoffRates({ coats: 2.5, waste: -1 })).toBeUndefined();
    expect(repairTakeoffRates({ coverage: 12, prices: { paint: 9, nope: 3, carpet: 'x', constructor: 1 } })).toEqual({
      coverage: 12,
      prices: { paint: 9 },
    });
  });

  it('loads through the schema: good rates kept, a broken key dropped', () => {
    const stored = { ...makeLayout(), takeoff: { waste: 15, prices: { skirting: 6 } } };
    expect(parseStoredLayout(JSON.parse(JSON.stringify(stored)))?.takeoff).toEqual({ waste: 15, prices: { skirting: 6 } });
    const broken = parseStoredLayout({ ...makeLayout(), takeoff: [1, 2] });
    expect(broken).not.toBeNull();
    expect(broken && 'takeoff' in broken).toBe(false);
  });
});
