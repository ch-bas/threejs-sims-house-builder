import { describe, expect, it } from 'vitest';
import { measureCpu } from './__testfixtures__/cpu-time';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { accessReport, checkAccess, doorClearWidth, entranceStorey, frontDoor, type AccessFinding } from './access-check';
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
  // A 1 m hall (wall faces 1 m apart) across the house between two rooms.
  const hall = (items: FurnitureItem[] = []): RoomLayout =>
    makeLayout({
      width: 8,
      height: 6,
      floors: [makeFloor({ interiorWalls: [wall('a', -4, -0.58, 4, -0.58), wall('b', -4, 0.58, 4, 0.58)], items })],
    });

  it('flags a hall narrower than the rule by its walls', () => {
    const iso = checkAccess(hall(), 0, 'iso').findings.filter((f) => f.kind === 'corridor');
    expect(iso).toHaveLength(1);
    expect(iso[0]?.kind === 'corridor' && iso[0].cause).toBe('walls');
    expect(iso[0]?.kind === 'corridor' && iso[0].width).toBeGreaterThan(0.95);
    expect(iso[0]?.kind === 'corridor' && iso[0].width).toBeLessThan(1.1);
    expect(checkAccess(hall(), 0, 'simple').findings.filter((f) => f.kind === 'corridor')).toEqual([]);
  });

  it('flags the pinch a console table makes', () => {
    const findings = checkAccess(hall([piece('console', 'side-table', 0, -0.35, 1, 0.3)]), 0, 'simple').findings.filter((f) => f.kind === 'corridor');
    expect(findings).toHaveLength(1);
    const finding = findings[0]!;
    expect(finding.kind === 'corridor' && finding.cause).toBe('furniture');
    expect(finding.kind === 'corridor' && finding.width).toBeCloseTo(0.7, 1);
    expect(finding.at?.x).toBeGreaterThan(-0.6);
    expect(finding.at?.x).toBeLessThan(0.6);
  });

  it('measures the hall between its walls, not through a doorway beside it', () => {
    const withDoors = (items: FurnitureItem[]): RoomLayout => {
      const layout = hall(items);
      const doors = [door('d1', 2, -0.58, 0), door('d2', 0, 0.58, 0)];
      return { ...layout, floors: [{ ...layout.floors[0]!, items: [...doors, ...items] }] };
    };
    expect(checkAccess(withDoors([]), 0, 'simple').findings.filter((f) => f.kind === 'corridor')).toEqual([]);
    const pinched = checkAccess(withDoors([piece('console', 'side-table', 1, -0.35, 1, 0.3)]), 0, 'iso').findings.find((f) => f.kind === 'corridor');
    expect(pinched?.kind === 'corridor' && pinched.cause).toBe('furniture');
    expect(pinched?.kind === 'corridor' && pinched.width).toBeCloseTo(0.7, 1);
    expect(pinched?.at?.x).toBeLessThan(1.6);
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

  it('keeps a report per layout object', () => {
    const layout = twoRooms();
    expect(accessReport(layout, 0, 'simple')).toBe(accessReport(layout, 0, 'simple'));
    expect(accessReport(layout, 0, 'iso')).not.toBe(accessReport(layout, 0, 'simple'));
  });

  it('checks a big furnished storey quickly', () => {
    const walls: InteriorWall[] = [];
    for (let i = -8; i <= 8; i += 4) walls.push(wall(`x${i}`, i, -10, i, 10), wall(`z${i}`, -10, i, 10, i));
    const items: FurnitureItem[] = [door('front', 0, -10, 0)];
    for (let i = 0; i < 150; i++) items.push(piece(`p${i}`, 'chair', -9 + (i % 15) * 1.2, -9 + Math.floor(i / 15) * 1.8, 0.5, 0.5));
    const layout = makeLayout({ width: 20, height: 20, floors: [makeFloor({ interiorWalls: walls, items })] });
    const { cpuMs } = measureCpu(() => checkAccess(layout, 0, 'iso'));
    expect(cpuMs).toBeLessThan(600);
  });
});
