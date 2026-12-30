import { afterEach, describe, expect, it } from 'vitest';
import { measureCpu } from './__testfixtures__/cpu-time';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { CURRENCY_SYMBOL } from './constants';
import { floorKeepOut } from './floor-keep-out';
import { formatUnitMoney } from './format';
import { setLanguage } from './i18n';
import { parseStoredLayout } from './schema';
import { houseTakeoff, measureFacades, measureRooms } from './takeoff';
import { DEFAULT_RATES, repairTakeoffRates, resolveRates, withTakeoffRates } from './takeoff-rates';
import { lineRoomLabel, parseRate, takeoffCsv, takeoffSheetHtml } from './takeoff-sheet';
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

  it('gives two rooms under one zone names of their own', () => {
    const layout = makeLayout({
      floors: [makeFloor({ interiorWalls: [partition()], zones: [{ id: 'z', name: 'Kitchen', color: '#fff', x: -3.8, z: -3.8, w: 7.6, d: 7.6 }] })],
    });
    expect(measureRooms(layout).map((room) => room.zoneName)).toEqual(['Kitchen', 'Kitchen (2)']);
  });

  it('keeps a typed zone name when numbering rooms under another zone', () => {
    const layout = makeLayout({
      floors: [
        makeFloor({
          interiorWalls: [partition({ x1: -2, x2: -2 }), partition({ id: 'w2' })],
          zones: [
            { id: 'a', name: 'Office', color: '#fff', x: -4, z: -4, w: 4, d: 8 },
            { id: 'b', name: 'Office (2)', color: '#fff', x: 0, z: -4, w: 4, d: 8 },
          ],
        }),
      ],
    });
    const rooms = measureRooms(layout);
    expect(rooms.find((room) => room.floorArea === 32)?.zoneName).toBe('Office (2)');
    expect(rooms.filter((room) => room.floorArea === 16).map((room) => room.zoneName)).toEqual(['Office', 'Office (3)']);
  });

  it('costs both faces of a stub and its skirting in the room it stands in', () => {
    const layout = makeLayout({ floors: [makeFloor({ interiorWalls: [{ id: 'stub', x1: 0, z1: -4, x2: 0, z2: 0, patternB: 'tile' }] })] });
    const rooms = measureRooms(layout);
    expect(rooms).toHaveLength(1);
    // 96 m² of shell, plus the stub's 4 m × 3 m on each face: paint on one, tiles on the other.
    expect(rooms[0]!.wallAreas.paint).toBeCloseTo(96 + 12);
    expect(rooms[0]!.wallAreas.wallTiles).toBeCloseTo(12);
    expect(rooms[0]!.skirting).toBeCloseTo(32 + 8);
  });

  it('costs the part of a partition that runs on past the room it closes', () => {
    // A wall across the house, and one from it running 2 m into the south room.
    const across = { id: 'across', x1: -4, z1: 0, x2: 4, z2: 0 };
    const spur = { id: 'spur', x1: 0, z1: 0, x2: 0, z2: 2 };
    const rooms = measureRooms(makeLayout({ floors: [makeFloor({ interiorWalls: [across, spur] })] }));
    expect(rooms).toHaveLength(2);
    const paint = rooms.reduce((sum, room) => sum + (room.wallAreas.paint ?? 0), 0);
    // Shell 96, the cross wall's two faces 48, the spur's two faces 12.
    expect(paint).toBeCloseTo(96 + 48 + 12);
  });

  it('costs every partition past the room-detection cap on both faces', () => {
    const walls: InteriorWall[] = Array.from({ length: 130 }, (_, i) => ({ id: `w${i}`, x1: -3.5 + (i % 10) * 0.7, z1: -3.5 + Math.floor(i / 10) * 0.5, x2: -3.3 + (i % 10) * 0.7, z2: -3.5 + Math.floor(i / 10) * 0.5 }));
    const rooms = measureRooms(makeLayout({ floors: [makeFloor({ interiorWalls: walls })] }));
    expect(rooms).toHaveLength(1);
    expect(rooms[0]!.wallAreas.paint).toBeCloseTo(96 + 130 * 0.2 * 3 * 2);
    expect(rooms[0]!.skirting).toBeCloseTo(32 + 130 * 0.4);
  });

  it('puts no finish or skirting on the strip between a wall and a stairwell', () => {
    // The stairwell stands 5 cm off the west wall upstairs.
    const stairs = makeItem({ id: 's', type: 'stairs', name: 'Stairs', width: 1.2, depth: 2.4, height: 3, position: { x: -3.3, z: 0 } });
    const layout = makeLayout({ floors: [makeFloor({ items: [stairs] }), makeFloor({ id: 'up', name: 'First Floor' })] });
    const well = floorKeepOut(layout, 1).find((rect) => rect.hole)!;
    expect(well.x0 + 4).toBeGreaterThan(0);
    const [upstairs] = measureRooms(layout).filter((room) => room.floorIndex === 1);
    const behind = well.z1 - well.z0;
    expect(upstairs!.skirting).toBeCloseTo(32 - behind);
    expect(upstairs!.wallAreas.paint).toBeCloseTo((32 - behind) * 3);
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
  it('follows a recessed entrance: no mouth, the porch walls, the porch door off', () => {
    const layout = makeLayout({ entrance: { width: 2, depth: 1.5 }, floors: [makeFloor({ items: [door('entrance-door', 0, -2.5)] })] });
    const [facade] = measureFacades(layout);
    // 30 m of front less the 2 m mouth, the 2 m back and two 1.5 m sides, 3 m high, less the door.
    expect(facade!.area).toBeCloseTo(35 * 3 - 0.9 * 2.05);
    expect(facade!.area.toFixed(1)).toBe('103.2');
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

describe('row labels beside typed zone names', () => {
  afterEach(async () => {
    await setLanguage('en');
  });

  // Two rooms; the zone lies over the first, so the second has no name.
  const twoRooms = (name: string | null) =>
    makeLayout({
      floors: [makeFloor({ interiorWalls: [partition()], ...(name === null ? {} : { zones: [{ id: 'z', name, color: '#fff', x: -3.8, z: -3.8, w: 3.6, d: 7.6 }] }) })],
    });
  const shown = (name: string | null): string[] => [...new Set(houseTakeoff(twoRooms(name)).lines.map(lineRoomLabel))];
  const csvRooms = (name: string | null): string[] => [
    ...new Set(
      takeoffCsv(twoRooms(name))
        .split('\r\n')
        .slice(1, -2)
        .map((row) => row.split(',')[1]!)
    ),
  ];
  const printed = (name: string | null): string[] => [...new Set([...takeoffSheetHtml(twoRooms(name), 'metric', 'today').matchAll(/<tr><td>([^<]*)<\/td>/g)].map((match) => match[1]!))];

  it('leaves the labels alone when no typed name reads like one', () => {
    expect(shown(null)).toEqual(['Room 1', 'Room 2', 'Outside walls']);
    expect(shown('Kitchen')).toEqual(['Kitchen', 'Room 2', 'Outside walls']);
    expect(csvRooms('Kitchen')).toEqual(['Kitchen', 'Room 2', 'Outside walls']);
    expect(houseTakeoff(twoRooms(null)).lines.every((line) => !('typedNames' in line))).toBe(true);
  });

  it('moves the unnamed room on when a zone is typed "Room 2"', () => {
    expect(shown('Room 2')).toEqual(['Room 2', 'Room 2 (2)', 'Outside walls']);
    expect(printed('Room 2')).toEqual(['Room 2', 'Room 2 (2)', 'Outside walls']);
    expect(csvRooms('Room 2')).toEqual(['Room 2', 'Room 2 (2)', 'Outside walls']);
  });

  it('keeps the other rows clear of a typed name as well', () => {
    expect(shown('Outside walls')).toEqual(['Outside walls', 'Room 2', 'Outside walls (2)']);
    expect(csvRooms('Outside walls')).toEqual(['Outside walls', 'Room 2', 'Outside walls (2)']);
  });

  it('checks the label of the shown language, and the English one in the CSV', async () => {
    await setLanguage('de');
    const [, german] = shown(null);
    expect(shown(german!)).toEqual([german, `${german} (2)`, shown(null)[2]]);
    expect(csvRooms(german!)).toEqual([german, 'Room 2', 'Outside walls']);
    expect(shown('Room 2')).toEqual(['Room 2', german, shown(null)[2]]);
    expect(csvRooms('Room 2')).toEqual(['Room 2', 'Room 2 (2)', 'Outside walls']);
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

describe('rate entry and unit prices', () => {
  it('reads a typed rate as the language writes numbers', () => {
    expect(parseRate('12.5', 'en')).toBe(12.5);
    expect(parseRate('1,250', 'en')).toBe(1250);
    expect(parseRate('12,5', 'de')).toBe(12.5);
    expect(parseRate('1.250,5', 'de')).toBe(1250.5);
    expect(parseRate('1 250,5', 'fr')).toBe(1250.5);
    expect(parseRate('１２．５', 'ja')).toBe(12.5);
    expect(parseRate(`${CURRENCY_SYMBOL}30`, 'en')).toBe(30);
    expect(parseRate('3 m', 'en')).toBeNull();
    expect(parseRate('', 'en')).toBeNull();
    expect(parseRate('abc', 'en')).toBeNull();
  });

  it('writes unit prices through the money format, with cents only when there are some', () => {
    expect(formatUnitMoney(12, 'en')).toBe(`${CURRENCY_SYMBOL}12`);
    expect(formatUnitMoney(1250.5, 'en')).toBe(`${CURRENCY_SYMBOL}1,250.50`);
    expect(formatUnitMoney(1250.5, 'de')).toBe(`${CURRENCY_SYMBOL}1.250,50`);
    expect(formatUnitMoney(0.05, 'en')).toBe(`${CURRENCY_SYMBOL}0.05`);
  });
});
