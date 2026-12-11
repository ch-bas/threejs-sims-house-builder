import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { groupItems, houseSummary, openingSides } from './house-summary';
import type { FurnitureItem } from './types';

const at = (id: string, type: string, name: string, x: number, z: number, extra: Partial<FurnitureItem> = {}): FurnitureItem =>
  makeItem({ id, type, name, width: 0.8, depth: 0.6, height: 1, position: { x, z }, ...extra });

/** 8 m × 8 m, split down the middle by a wall with a door in it, a window in the west room's north wall. */
function twoRoomHouse(items: FurnitureItem[] = []) {
  return makeLayout({
    floors: [
      makeFloor({
        interiorWalls: [{ id: 'w1', x1: 0, z1: -4, x2: 0, z2: 4 }],
        items: [
          at('door', 'door', 'Door', 0, 0, { rotation: Math.PI / 2, depth: 0.15 }),
          at('window', 'window', 'Window', -2, -4, { depth: 0.15 }),
          ...items,
        ],
      }),
    ],
  });
}

describe('houseSummary (#1182)', () => {
  it('reads the rooms the walls make, with their sizes, openings and furniture', () => {
    const summary = houseSummary(
      twoRoomHouse([
        at('sofa', 'sofa', 'Sofa', -2, 1),
        at('c1', 'chair', 'Chair', 2, 1),
        at('c2', 'chair', 'Chair', 2, 2),
        at('table', 'dining-table', 'Dining Table', 2, -1),
        at('tree', 'tree', 'Tree', 6, 0),
      ])
    );
    expect(summary.storeys).toHaveLength(1);
    expect(summary.rooms).toBe(2);
    expect(summary.doors).toBe(1);
    expect(summary.windows).toBe(1);
    expect(summary.items).toBe(5);
    const [storey] = summary.storeys;
    const west = storey!.rooms.find((room) => room.items.some((group) => group.label === 'Sofa'))!;
    const east = storey!.rooms.find((room) => room.items.some((group) => group.label === 'Chair'))!;
    expect(west.name).toBeNull();
    // The door joins both rooms; the window is the west room's alone.
    expect(west.doors).toBe(1);
    expect(east.doors).toBe(1);
    expect(west.windows).toBe(1);
    expect(east.windows).toBe(0);
    expect(east.items).toEqual([
      { label: 'Chair', count: 2 },
      { label: 'Dining Table', count: 1 },
    ]);
    expect(west.size!.width).toBeCloseTo(4);
    expect(west.size!.depth).toBeCloseTo(8);
    expect(west.area).toBeCloseTo(32);
    expect(storey!.outside).toEqual([{ label: 'Tree', count: 1 }]);
    expect(storey!.elsewhere).toEqual([]);
  });

  it('names a room after the zone over it, and numbers the rest', () => {
    const layout = twoRoomHouse([at('bed', 'bed', 'Bed', -2, 2), at('lamp', 'lamp', 'Lamp', 2, 2)]);
    layout.floors[0]!.zones = [{ id: 'z1', name: 'Bedroom', color: '#ef4444', x: -4, z: -4, w: 4, d: 8 }];
    const [storey] = houseSummary(layout).storeys;
    expect(storey!.rooms.map((room) => room.name)).toContain('Bedroom');
    const bedroom = storey!.rooms.find((room) => room.name === 'Bedroom')!;
    const other = storey!.rooms.find((room) => room !== bedroom)!;
    expect(bedroom.items).toEqual([{ label: 'Bed', count: 1 }]);
    expect(other.name).toBeNull();
    expect(other.items).toEqual([{ label: 'Lamp', count: 1 }]);
  });

  it('reads an open plan by its zones, and leaves furniture in no zone elsewhere', () => {
    const layout = makeLayout({
      floors: [makeFloor({ items: [at('bed', 'bed', 'Bed', -2, 2), at('lamp', 'lamp', 'Lamp', 2, 2)] })],
    });
    layout.floors[0]!.zones = [{ id: 'z1', name: 'Bedroom', color: '#ef4444', x: -4, z: -4, w: 4, d: 8 }];
    const [storey] = houseSummary(layout).storeys;
    expect(storey!.rooms).toHaveLength(1);
    expect(storey!.rooms[0]).toMatchObject({ name: 'Bedroom', area: 32, size: { width: 4, depth: 8 } });
    expect(storey!.rooms[0]!.items).toEqual([{ label: 'Bed', count: 1 }]);
    expect(storey!.elsewhere).toEqual([{ label: 'Lamp', count: 1 }]);
  });

  it('reads one open room when there are no walls, and every storey in order', () => {
    const layout = makeLayout({
      floors: [makeFloor({ items: [at('s', 'sofa', 'Sofa', 0, 0)] }), makeFloor({ id: 'up', name: 'First Floor' })],
    });
    const summary = houseSummary(layout);
    expect(summary.storeys.map((storey) => storey.floor.name)).toEqual(['Ground Floor', 'First Floor']);
    expect(summary.storeys[0]!.rooms).toHaveLength(1);
    expect(summary.storeys[0]!.rooms[0]!.size).toEqual({ width: 8, depth: 8 });
    expect(summary.storeys[1]!.items).toBe(0);
    // A bare storey is empty, not a room.
    expect(summary.storeys[1]!.rooms).toEqual([]);
    expect(summary.rooms).toBe(1);
  });

  it('gives a cut-corner house its own floor area and calls it L-shaped', () => {
    const plain = houseSummary(makeLayout());
    expect(plain.lShaped).toBe(false);
    expect(plain.area).toBeCloseTo(64);
    const cut = houseSummary(makeLayout({ cutout: { corner: 'ne', width: 3, depth: 2 } }));
    expect(cut.lShaped).toBe(true);
    expect(cut.area).toBeCloseTo(58);
    expect(cut.width).toBe(8);
  });

  it('skips furniture not yet placed', () => {
    const { position: _none, ...unplaced } = at('u', 'sofa', 'Sofa', 0, 0);
    const summary = houseSummary(makeLayout({ floors: [makeFloor({ items: [unplaced] })] }));
    expect(summary.items).toBe(0);
  });
});

describe('groupItems', () => {
  it('counts by shown name, most first, then by name', () => {
    expect(groupItems([at('a', 'lamp', 'Lamp', 0, 0), at('b', 'chair', 'Chair', 0, 0), at('c', 'chair', 'Chair', 0, 0)])).toEqual([
      { label: 'Chair', count: 2 },
      { label: 'Lamp', count: 1 },
    ]);
  });
});

describe('openingSides', () => {
  it('looks either side of the face, past half the depth', () => {
    const sides = openingSides(at('d', 'door', 'Door', 1, 2, { rotation: 0, depth: 0.2 }));
    expect(sides[0]!.x).toBeCloseTo(1);
    expect(sides[0]!.z).toBeCloseTo(2.35);
    expect(sides[1]!.z).toBeCloseTo(1.65);
  });
});
