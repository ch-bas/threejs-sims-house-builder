import { describe, expect, it } from 'vitest';
import { fastestCpu, measureCpu } from './__testfixtures__/cpu-time';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { accessReport, checkAccess, doorClearWidth, entranceStorey, frontDoor, storeyAccess, type AccessFinding } from './access-check';
import { isAccessRuleSet } from './access-rules';
import { MAX_ROOM_WALLS } from './room-detect';
import { ENTRANCE_DOOR_ID } from './street';
import type { FurnitureItem, InteriorWall, RoomLayout } from './types';

const door = (id: string, x: number, z: number, rotation: number, extra: Partial<FurnitureItem> = {}): FurnitureItem =>
  makeItem({ id, type: 'door', name: 'Door', category: 'structure', width: 0.9, depth: 0.12, height: 2.05, position: { x, z }, rotation, ...extra });
const piece = (id: string, type: string, x: number, z: number, width: number, depth: number, extra: Partial<FurnitureItem> = {}): FurnitureItem =>
  makeItem({ id, type, name: type, width, depth, height: 0.9, position: { x, z }, rotation: 0, ...extra });
const wall = (id: string, x1: number, z1: number, x2: number, z2: number): InteriorWall => ({ id, x1, z1, x2, z2 });

/**
 * 8 × 6 m, the front door in the north wall at x = −2, a partition down
 * x = 0 with a door in its middle: a bedroom west, a bathroom east.
 */
function twoRooms(extra: FurnitureItem[] = []): RoomLayout {
  return makeLayout({
    width: 8,
    height: 6,
    floors: [
      makeFloor({
        interiorWalls: [wall('w', 0, -3, 0, 3)],
        items: [
          door('front', -2, -3, 0),
          door('inner', 0, 0, Math.PI / 2),
          piece('bed', 'bed', -2.5, 1.5, 1.6, 2),
          piece('toilet', 'toilet', 3.5, 2.5, 0.4, 0.7),
          piece('basin', 'bathroom-sink', 3.5, 1, 0.6, 0.45),
          ...extra,
        ],
      }),
    ],
  });
}

const kinds = (findings: readonly AccessFinding[]): string[] => findings.map((finding) => finding.id).sort();

describe('doorClearWidth (#1107)', () => {
  it('measures what each style leaves open', () => {
    expect(doorClearWidth({ type: 'door', width: 0.9 })).toBeCloseTo(0.75);
    expect(doorClearWidth({ type: 'door', width: 1.6, openingStyle: 'double' })).toBeCloseTo(1.42);
    expect(doorClearWidth({ type: 'door', width: 2, openingStyle: 'sliding' })).toBeCloseTo(1.88 * 0.45);
    expect(doorClearWidth({ type: 'door', width: 1.2, openingStyle: 'arch' })).toBeCloseTo(1.08);
    expect(doorClearWidth({ type: 'door', width: 0.9, openingStyle: 'bifold' })).toBeCloseTo(0.66);
  });
});

describe('rule sets', () => {
  it('knows its own ids only', () => {
    expect(isAccessRuleSet('ada')).toBe(true);
    expect(isAccessRuleSet('constructor')).toBe(false);
    expect(isAccessRuleSet(3)).toBe(false);
  });
});

describe('checkAccess doors (#1107)', () => {
  it('passes a standard door on the simple rule and flags it on the stricter ones', () => {
    const layout = twoRooms();
    expect(checkAccess(layout, 0, 'simple').findings.filter((f) => f.kind === 'door')).toEqual([]);
    const iso = checkAccess(layout, 0, 'iso').findings.filter((f) => f.kind === 'door');
    expect(iso.map((f) => f.id).sort()).toEqual(['door:front', 'door:inner']);
    const inner = iso.find((f) => f.id === 'door:inner');
    expect(inner?.kind === 'door' && inner.width).toBeCloseTo(0.75);
    expect(inner?.kind === 'door' && inner.need).toBe(0.8);
  });

  it('marks the clear span along the wall', () => {
    const finding = checkAccess(twoRooms(), 0, 'ada').findings.find((f) => f.id === 'door:inner');
    expect(finding?.mark?.kind).toBe('span');
    if (finding?.mark?.kind !== 'span') return;
    // The partition runs north–south: the span does too.
    expect(finding.mark.a.x).toBeCloseTo(0);
    expect(Math.abs(finding.mark.b.z - finding.mark.a.z)).toBeCloseTo(0.75);
  });
});

describe('checkAccess route (#1107)', () => {
  it('finds a step-free way to the bedroom and the bathroom, and says there is no kitchen', () => {
    const report = checkAccess(twoRooms(), 0, 'simple');
    expect(kinds(report.findings)).toEqual(['routeMissing:kitchen']);
    expect(report.routes.map((route) => route.room).sort()).toEqual(['bathroom', 'bedroom']);
    const bathroom = report.routes.find((route) => route.room === 'bathroom')!;
    // It starts inside the front door and ends east of the partition.
    expect(bathroom.points[0]!.z).toBeGreaterThan(-3);
    expect(bathroom.points.at(-1)!.x).toBeGreaterThan(0);
  });

  it('reports a room no wheelchair reaches: a wardrobe in front of its door', () => {
    const report = checkAccess(twoRooms([piece('wardrobe', 'wardrobe', 0.45, 0, 0.6, 1.4, { height: 2 })]), 0, 'simple');
    expect(kinds(report.findings)).toContain('routeBlocked:bathroom');
    expect(report.routes.map((route) => route.room)).toEqual(['bedroom']);
  });

  it('starts at the porch door when there is one, else the north door', () => {
    const layout = twoRooms([door('back', 2, 3, 0)]);
    expect(frontDoor(layout, layout.floors[0]!)?.door.id).toBe('front');
    const porch = twoRooms([door(ENTRANCE_DOOR_ID, 2, -2, 0)]);
    expect(frontDoor(porch, porch.floors[0]!)?.door.id).toBe(ENTRANCE_DOOR_ID);
  });

  it('flags a storey with no way in', () => {
    const layout = makeLayout({ width: 6, height: 6, floors: [makeFloor({ items: [piece('bed', 'bed', 0, 0, 1.6, 2)] })] });
    expect(kinds(checkAccess(layout, 0, 'simple').findings)).toEqual(['noEntrance']);
  });

  it('flags a front door blocked from inside', () => {
    const layout = twoRooms([piece('dresser', 'dresser', -2, -2.4, 2.4, 1, { height: 1 })]);
    expect(kinds(checkAccess(layout, 0, 'simple').findings)).toContain('entranceBlocked:front');
  });

  it('checks the route on the entrance storey only', () => {
    const layout: RoomLayout = { ...twoRooms(), floors: [...twoRooms().floors, makeFloor({ id: 'up', name: 'First Floor', items: [] })] };
    expect(entranceStorey(layout)).toBe(0);
    const upstairs = checkAccess(layout, 1, 'simple');
    expect(upstairs.findings).toEqual([]);
    expect(upstairs.routes).toEqual([]);
  });
});


describe('checkAccess corridors and turning circles (#1107)', () => {
  // A 1 m hall (wall faces 1 m apart) across the house between two rooms, a door into each.
  const hall = (items: FurnitureItem[] = []): RoomLayout =>
    makeLayout({
      width: 8,
      height: 6,
      floors: [
        makeFloor({
          interiorWalls: [wall('a', -4, -0.58, 4, -0.58), wall('b', -4, 0.58, 4, 0.58)],
          items: [door('d1', 2, -0.58, 0), door('d2', 0, 0.58, 0), ...items],
        }),
      ],
    });
  const corridors = (layout: RoomLayout, rules: 'simple' | 'iso' | 'ada'): Extract<AccessFinding, { kind: 'corridor' }>[] =>
    checkAccess(layout, 0, rules).findings.filter((f): f is Extract<AccessFinding, { kind: 'corridor' }> => f.kind === 'corridor');

  it('flags a hall narrower than the rule by its walls', () => {
    const iso = corridors(hall(), 'iso');
    expect(iso).toHaveLength(1);
    expect(iso[0]!.cause).toBe('walls');
    expect(iso[0]!.width).toBeCloseTo(1, 2);
    expect(iso[0]!.approx).toBe(false);
    expect(corridors(hall(), 'simple')).toEqual([]);
  });

  it('flags the pinch a console table makes, and where', () => {
    const findings = corridors(hall([piece('console', 'side-table', 0, -0.35, 1, 0.3)]), 'simple');
    expect(findings).toHaveLength(1);
    const finding = findings[0]!;
    expect(finding.cause).toBe('furniture');
    expect(finding.width).toBeCloseTo(0.7, 2);
    expect(finding.at.x).toBeGreaterThan(-0.6);
    expect(finding.at.x).toBeLessThan(0.6);
  });

  it('takes the wider way past a piece in the middle of a corridor', () => {
    // A 0.3 m plinth from z −0.05 to 0.25: 0.45 m clear north of it, 0.25 m south.
    const findings = corridors(hall([piece('plinth', 'side-table', 1, 0.1, 0.3, 0.3)]), 'simple');
    expect(findings.map((f) => f.cause)).toEqual(['furniture']);
    expect(findings[0]!.width).toBeCloseTo(0.45, 2);
  });

  it('measures the hall between its walls, not through a doorway beside it', () => {
    expect(corridors(hall(), 'simple')).toEqual([]);
    const pinched = corridors(hall([piece('console', 'side-table', 1, -0.35, 1, 0.3)]), 'iso').find((f) => f.cause === 'furniture');
    expect(pinched?.width).toBeCloseTo(0.7, 2);
    expect(pinched?.at.x).toBeLessThan(1.6);
    expect(corridors(hall([piece('console', 'side-table', 1, -0.35, 1, 0.3)]), 'iso').find((f) => f.cause === 'walls')?.width).toBeCloseTo(1, 2);
  });

  it('flags an L-shaped corridor by its legs, not its wide corner', () => {
    // Wall centres 1 m from the shell: 0.92 m clear, round the north and east sides of an 8 × 6 m house.
    const layout = makeLayout({
      width: 8,
      height: 6,
      floors: [
        makeFloor({
          interiorWalls: [wall('a', -4, -2, 3, -2), wall('b', 3, -2, 3, 3)],
          items: [door('front', -3, -3, 0), door('inner', 0, -2, 0), door('side', 4, 2, Math.PI / 2)],
        }),
      ],
    });
    const found = corridors(layout, 'iso');
    expect(found.map((f) => f.cause)).toEqual(['walls']);
    expect(found[0]!.width).toBeCloseTo(0.92, 2);
    // Narrower still: 0.84 m clear fails the simple rule too.
    const narrow = makeLayout({
      ...layout,
      floors: [{ ...layout.floors[0]!, interiorWalls: [wall('a', -4, -2.08, 2.92, -2.08), wall('b', 2.92, -2.08, 2.92, 3)], items: [door('front', -3, -3, 0), door('inner', 0, -2.08, 0), door('side', 4, 2, Math.PI / 2)] }],
    });
    expect(corridors(narrow, 'simple').map((f) => [f.cause, Number(f.width.toFixed(2))])).toEqual([['walls', 0.84]]);
  });

  it('flags a corridor that tapers from 1.5 m to 0.8 m', () => {
    // The south wall slants: 1.5 m clear at the west end, 0.8 m at the east.
    const layout = makeLayout({
      width: 8,
      height: 6,
      floors: [
        makeFloor({
          interiorWalls: [wall('slant', -4, -1.42, 4, -2.12)],
          items: [door('front', -3, -3, 0), door('east', 2, -3, 0)],
        }),
      ],
    });
    const found = corridors(layout, 'simple');
    expect(found.map((f) => f.cause)).toEqual(['walls']);
    expect(found[0]!.width).toBeLessThan(0.9);
    expect(found[0]!.width).toBeGreaterThan(0.78);
    expect(found[0]!.at.x).toBeGreaterThan(2.5);
  });

  it('treats a narrow dead end with one door as a room, not a corridor', () => {
    const layout = makeLayout({
      width: 8,
      height: 6,
      floors: [makeFloor({ interiorWalls: [wall('a', -4, -0.58, 4, -0.58), wall('b', -4, 0.58, 4, 0.58)], items: [door('d1', 2, -0.58, 0)] })],
    });
    const report = checkAccess(layout, 0, 'iso');
    expect(report.findings.filter((f) => f.kind === 'corridor')).toEqual([]);
    expect(report.corridorsChecked).toBe(0);
    // It is asked for a turning circle instead, which a 1 m room can't give.
    expect(report.findings.some((f) => f.kind === 'turning' && f.cause === 'size' && f.at.z > -0.5 && f.at.z < 0.5)).toBe(true);
  });

  it('flags a room whose furniture leaves no turning circle, and one too small for it', () => {
    // A 3 × 3 m room in the north-west corner with a big bed, and a 1.45 × 1.6 m room beside it.
    const layout = makeLayout({
      width: 8,
      height: 6,
      floors: [
        makeFloor({
          interiorWalls: [wall('s', -4, 0, 0, 0), wall('e', -1, -3, -1, 0), wall('e2', 0.45, -3, 0.45, 0), wall('s2', -1, -1.4, 0.45, -1.4)],
          items: [piece('bed', 'bed', -2.5, -1.5, 1.8, 2.2)],
        }),
      ],
    });
    const turning = checkAccess(layout, 0, 'simple').findings.filter((f) => f.kind === 'turning');
    const causes = turning.map((f) => (f.kind === 'turning' ? `${f.room}:${f.cause}` : '')).sort();
    expect(causes).toEqual(['bedroom:furniture', 'null:size']);
  });

  it('measures the turning circle exactly and says "about" near the rule', () => {
    // A 1.5 m square room (wall faces): its circle is 1.5 m to the millimetre, a hair under ADA-like's 1.525 m.
    const layout = makeLayout({
      width: 8,
      height: 6,
      floors: [makeFloor({ interiorWalls: [wall('e', -2.42, -3, -2.42, -1.42), wall('s', -4, -1.42, -2.42, -1.42)], items: [] })],
    });
    const simple = checkAccess(layout, 0, 'simple').findings.filter((f) => f.kind === 'turning');
    expect(simple).toEqual([]);
    const ada = checkAccess(layout, 0, 'ada').findings.find((f) => f.kind === 'turning');
    expect(ada?.kind === 'turning' && ada.width).toBeCloseTo(1.5, 3);
    expect(ada?.kind === 'turning' && ada.approx).toBe(true);
  });

  it('keys findings by the room, not its place in the list', () => {
    const before = checkAccess(hall(), 0, 'iso').findings.find((f) => f.kind === 'corridor')!.id;
    // A wall added elsewhere adds a room ahead of the hall in the list.
    const layout = hall();
    const moved: RoomLayout = { ...layout, floors: [{ ...layout.floors[0]!, interiorWalls: [wall('x', -1, 0.58, -1, 3), ...(layout.floors[0]!.interiorWalls ?? [])] }] };
    expect(checkAccess(moved, 0, 'iso').findings.find((f) => f.kind === 'corridor')!.id).toBe(before);
  });
});

describe('checkAccess route targets (#1107)', () => {
  it('routes to a room by its fixtures, whatever else stands in it', () => {
    // The bed moves into the bathroom: a bathroom by its scores, but a bed to reach all the same.
    const layout = twoRooms([piece('bed2', 'bed', 2, -1.5, 1.6, 2)]);
    const moved: RoomLayout = { ...layout, floors: [{ ...layout.floors[0]!, items: layout.floors[0]!.items.filter((item) => item.id !== 'bed') }] };
    const report = checkAccess(moved, 0, 'simple');
    expect(report.routes.map((route) => route.room).sort()).toEqual(['bathroom', 'bedroom']);
    expect(report.routes.find((route) => route.room === 'bedroom')!.points.at(-1)!.x).toBeGreaterThan(0);
  });

  it('reaches a kitchen the kitchen check counts: a sink, a hob and a fridge', () => {
    const kitchen = [piece('sink', 'kitchen-sink', 2, -2.6, 0.9, 0.6), piece('hob', 'stove', 3.3, -2.6, 0.7, 0.6), piece('fridge', 'fridge', 3.6, -1, 0.7, 0.7)];
    const report = checkAccess(twoRooms(kitchen), 0, 'simple');
    expect(report.routes.map((route) => route.room).sort()).toEqual(['bathroom', 'bedroom', 'kitchen']);
  });
});

describe('checkAccess limits', () => {
  it('skips room checks past the wall cut-off, and says so', () => {
    const walls = Array.from({ length: MAX_ROOM_WALLS + 1 }, (_, i) => wall(`w${i}`, -3 + (i % 10) * 0.01, -1, -3 + (i % 10) * 0.01, 1));
    const layout = twoRooms();
    const capped: RoomLayout = { ...layout, floors: [{ ...layout.floors[0]!, interiorWalls: walls }] };
    const report = checkAccess(capped, 0, 'simple');
    expect(report.roomsCapped).toBe(true);
    expect(report.findings.every((f) => f.kind === 'door')).toBe(true);
  });

  it('keeps a report per layout object, and measures a storey once for every rule set', () => {
    const layout = twoRooms();
    expect(accessReport(layout, 0, 'simple')).toBe(accessReport(layout, 0, 'simple'));
    expect(accessReport(layout, 0, 'iso')).not.toBe(accessReport(layout, 0, 'simple'));
    const storey = storeyAccess(layout, 0);
    accessReport(layout, 0, 'ada');
    expect(storeyAccess(layout, 0)).toBe(storey);
    // A new rule set costs next to nothing once the storey is measured.
    const { cpuMs } = measureCpu(() => checkAccess(layout, 0, 'ada'));
    expect(cpuMs).toBeLessThan(5);
  });

  const furnished = (width: number, depth: number): RoomLayout => {
    const walls: InteriorWall[] = [];
    for (let x = -width / 2 + 4; x < width / 2; x += 4) walls.push(wall(`x${x}`, x, -depth / 2, x, depth / 2));
    for (let z = -depth / 2 + 4; z < depth / 2; z += 4) walls.push(wall(`z${z}`, -width / 2, z, width / 2, z));
    const items: FurnitureItem[] = [door('front', 0.5, -depth / 2, 0)];
    for (let i = 0; i < 150; i++) items.push(piece(`p${i}`, 'chair', -width / 2 + 1 + (i % 15) * (width - 2) / 15, -depth / 2 + 1 + Math.floor(i / 15) * (depth - 2) / 10, 0.5, 0.5));
    return makeLayout({ width, height: depth, floors: [makeFloor({ interiorWalls: walls, items })] });
  };

  it('checks a big furnished storey quickly', () => {
    const { cpuMs } = fastestCpu(() => checkAccess(furnished(20, 20), 0, 'iso'));
    // The fastest of three reads 55 to 110 ms here. 500 ms leaves a slower CI
    // runner about five times that, and still catches every collider visiting
    // the whole grid instead of its own window (540 to 590 ms; 600 let it by).
    expect(cpuMs).toBeLessThan(500);
  });

  it('checks a 40 × 30 m storey on its coarser grid quickly', () => {
    const { result, cpuMs } = fastestCpu(() => {
      const layout = furnished(40, 30);
      return { layout, report: checkAccess(layout, 0, 'iso') };
    });
    expect(storeyAccess(result.layout, 0)!.cell).toBeGreaterThan(0.05);
    expect(result.report.roomsChecked).toBeGreaterThan(20);
    // Fastest-of-three local readings are ~90 ms; 500 ms guards against the
    // coarser-grid check going quadratic while leaving room for slower CI runners.
    expect(cpuMs).toBeLessThan(500);
  });
});
