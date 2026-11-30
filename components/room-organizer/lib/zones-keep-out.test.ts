import { describe, expect, it } from 'vitest';
import { measureCpu } from './__testfixtures__/cpu-time';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { floorKeepOut, stairwellKeepOut } from './floor-keep-out';
import { layoutToDxf } from './plan-export/dxf';
import { layoutToSvg } from './plan-export/svg';
import { floorRooms, regionsOutside } from './room-detect';
import { zoneArea, zoneFromRoom, zoneRings, zoneStats } from './zones';
import type { KeepOutRect } from './geometry';
import type { FurnitureItem, InteriorWall, RoomLayout, RoomZone } from './types';

// One rule for a zone's floor (#774): the zone less the storey's keep-out, so
// a rectangle drawn over a stairwell and a polygon made from the room around
// it measure the same floor.

const partition: InteriorWall[] = [{ id: 'p', x1: 0, z1: -4, x2: 0, z2: 4 }];

function stairs(overrides: Partial<FurnitureItem> = {}): FurnitureItem {
  return makeItem({ id: 'stairs', type: 'stairs', name: 'Stairs', width: 1, depth: 3, height: 2.7, position: { x: 2.5, z: 0 }, ...overrides });
}

function house(stair: FurnitureItem, zones: RoomZone[] = []): RoomLayout {
  return makeLayout({
    width: 10,
    height: 8,
    floors: [makeFloor({ id: 'g', items: [stair] }), makeFloor({ id: 'u', name: 'Upper', interiorWalls: partition, zones })],
  });
}

const eastRect: RoomZone = { id: 'r', name: 'Landing', color: '#3b82f6', x: 0, z: -4, w: 5, d: 8 };

function holeArea(layout: RoomLayout): number {
  return stairwellKeepOut(layout.floors, 1).reduce((sum, rect) => sum + (rect.x1 - rect.x0) * (rect.z1 - rect.z0), 0);
}

describe('zone areas leave the stairwell out (#774)', () => {
  it('a rectangle over a stairwell and the polygon of the same room agree', () => {
    const layout = house(stairs());
    const keepOut = floorKeepOut(layout, 1);
    const hole = holeArea(layout);
    expect(hole).toBeGreaterThan(1);
    const room = floorRooms(layout, 1).find((entry) => entry.anchor.x > 0)!;
    const polygon: RoomZone = { id: 'q', ...zoneFromRoom(room, 'East', '#000') };
    expect(zoneArea(eastRect, keepOut)).toBeCloseTo(40 - hole, 6);
    expect(zoneArea(polygon, keepOut)).toBeCloseTo(40 - hole, 6);
    expect(zoneStats(eastRect, [], keepOut).area).toBeCloseTo(zoneStats(polygon, [], keepOut).area, 6);
    // Without the keep-out, a rectangle is its w × d: old callers get what they had.
    expect(zoneArea(eastRect)).toBe(40);
  });

  it('a zone beside the stairwell loses nothing', () => {
    const layout = house(stairs());
    expect(zoneArea({ x: -5, z: -4, w: 5, d: 8 }, floorKeepOut(layout, 1))).toBe(40);
    // The ground floor has no hole: its zones keep their whole floor.
    expect(zoneArea(eastRect, floorKeepOut(layout, 0))).toBe(40);
  });

  it('rotated and winder stairwells clip exactly, as the planar regions measure them', () => {
    for (const stair of [
      stairs({ rotation: Math.PI / 2, position: { x: 2.5, z: 1 } }),
      stairs({ rotation: 0.4 }),
      stairs({ stairsShape: 'winder', width: 2, depth: 3 }),
      stairs({ stairsShape: 'winder', width: 2, depth: 3, rotation: 0.7 }),
    ]) {
      const layout = house(stair);
      const keepOut = floorKeepOut(layout, 1);
      const [outline] = zoneRings(eastRect);
      const regions = regionsOutside(outline!, [], keepOut).reduce((sum, region) => sum + region.area, 0);
      expect(zoneArea(eastRect, keepOut)).toBeCloseTo(regions, 6);
      expect(zoneArea(eastRect, keepOut)).toBeLessThan(40);
    }
  });

  it('keep-out that overlaps itself is counted once', () => {
    const zone = { x: 0, z: 0, w: 4, d: 4 };
    const overlapping: KeepOutRect[] = [
      { x0: 1, x1: 3, z0: 1, z1: 3, hole: true },
      { x0: 2, x1: 4, z0: 2, z1: 5, hole: true },
    ];
    // 16 less the union: 4 + 4 (the part of the second inside) − 1 shared.
    expect(zoneArea(zone, overlapping)).toBeCloseTo(16 - 7, 6);
  });

  it('the plan exports print the floor less the hole', () => {
    const layout = house(stairs(), [eastRect]);
    const expected = (40 - holeArea(layout)).toFixed(1);
    expect(expected).not.toBe('40.0');
    expect(layoutToSvg(layout, layout.floors[1]!)).toContain(`${expected} m²`);
    // The DXF spells m² in its own code page.
    expect(layoutToDxf(layout, layout.floors[1]!)).toContain(`${expected} m`);
  });
});

describe('zone labels on a repaint (#774 review)', () => {
  const overlapping: KeepOutRect[] = [
    { x0: 1, x1: 3, z0: 1, z1: 3, hole: true },
    { x0: 2, x1: 4, z0: 2, z1: 5, hole: true },
  ];
  const zones: RoomZone[] = Array.from({ length: 30 }, (_, i) => ({ id: `z${i}`, name: 'Z', color: '#000', x: 0, z: 0, w: 4 + i * 0.01, d: 4 }));

  it('measures 30 zones over overlapping keep-out once, not on every paint', () => {
    const first = zones.map((zone) => zoneArea(zone, overlapping));
    const { result, cpuMs } = measureCpu(() => {
      let again: number[] = [];
      for (let paint = 0; paint < 20; paint++) again = zones.map((zone) => zoneArea(zone, [...overlapping.map((rect) => ({ ...rect }))]));
      return again;
    });
    expect(result).toEqual(first);
    // 20 repaints of 30 labels: a planar walk each would be hundreds of ms.
    expect(cpuMs).toBeLessThan(20);
  });

  it('measures again when the keep-out or the zone changes', () => {
    const zone = zones[0]!;
    expect(zoneArea(zone, overlapping)).toBeCloseTo(16 - 7, 6);
    expect(zoneArea(zone, [overlapping[0]!])).toBeCloseTo(12, 6);
    expect(zoneArea({ ...zone, w: 2 }, overlapping)).toBeCloseTo(8 - 2, 6);
  });

  it('measures again when a zone object takes a new outline or new holes in place', () => {
    const keepOut: KeepOutRect[] = [{ x0: 3, x1: 4, z0: 0, z1: 1, hole: true }];
    const square = [{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 4 }, { x: 0, z: 4 }];
    const zone: RoomZone = { id: 'p', name: 'P', color: '#000', x: 0, z: 0, w: 4, d: 4, outline: square };
    expect(zoneArea(zone, keepOut)).toBeCloseTo(15, 6);
    // Same rectangle, an L now: the cached square must not answer.
    zone.outline = [{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 2 }, { x: 2, z: 2 }, { x: 2, z: 4 }, { x: 0, z: 4 }];
    expect(zoneArea(zone, keepOut)).toBeCloseTo(11, 6);
    zone.holes = [[{ x: 0.5, z: 0.5 }, { x: 1.5, z: 0.5 }, { x: 1.5, z: 1.5 }, { x: 0.5, z: 1.5 }]];
    expect(zoneArea(zone, keepOut)).toBeCloseTo(10, 6);
  });
});
