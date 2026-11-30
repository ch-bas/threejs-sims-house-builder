import { makeFloor, makeItem, makeLayout } from '../../__testfixtures__/fixtures';
import type { FloorLayout, FurnitureItem, InteriorWall, RoomLayout } from '../../types';
import type { Commission, Resident } from '../types';

/**
 * Houses for the move-in day and critic tests: one well-planned two-storey
 * family house, and helpers to spoil it one flaw at a time.
 */

type Spec = Partial<FurnitureItem> & Pick<FurnitureItem, 'id' | 'type'>;

export function item(spec: Spec): FurnitureItem {
  const category = categoryOf(spec.type);
  return makeItem({ name: spec.type, ...(category ? { category } : {}), ...spec });
}

function categoryOf(type: string): FurnitureItem['category'] | null {
  if (type === 'door' || type === 'window' || type === 'stairs') return 'structure';
  if (['garden-bench', 'bbq', 'picnic-table', 'tree', 'pool'].includes(type)) return 'outdoor';
  return null;
}

export function wall(id: string, x1: number, z1: number, x2: number, z2: number): InteriorWall {
  return { id, x1, z1, x2, z2 };
}

const NORTH = 0;
const SOUTH = Math.PI;
const EAST_WALL = -Math.PI / 2;
const WEST_WALL = Math.PI / 2;

/** A door 0.9 m wide; on a wall along z, `rotation` ±π/2 says which way it opens. */
export function door(id: string, x: number, z: number, rotation: number): FurnitureItem {
  return item({ id, type: 'door', width: 0.9, depth: 0.12, height: 2.05, position: { x, z }, rotation });
}

export function window_(id: string, x: number, z: number, rotation: number): FurnitureItem {
  return item({ id, type: 'window', width: 1.2, depth: 0.12, height: 1.2, position: { x, z }, rotation });
}

/** The ground storey: kitchen-diner to the west, living room to the east, the stairs in it. */
export function groundItems(): FurnitureItem[] {
  return [
    // Kitchen along the north wall: fridge, stove, 2.6 m of worktop.
    item({ id: 'fridge', type: 'fridge', width: 0.7, depth: 0.7, height: 1.8, position: { x: -4.45, z: -3.4 }, rotation: 0 }),
    item({ id: 'stove', type: 'stove', width: 0.7, depth: 0.65, height: 0.9, position: { x: -3.7, z: -3.4 }, rotation: 0 }),
    item({ id: 'counter', type: 'counter', width: 1.6, depth: 0.6, height: 0.9, position: { x: -2.5, z: -3.4 }, rotation: 0 }),
    item({ id: 'sink', type: 'kitchen-sink', width: 1.0, depth: 0.6, height: 0.9, position: { x: -1.15, z: -3.4 }, rotation: 0 }),
    // Dining table for four.
    item({ id: 'table', type: 'dining-table', width: 1.6, depth: 0.9, height: 0.75, position: { x: -2.5, z: 0.5 }, rotation: 0 }),
    item({ id: 'chair-n1', type: 'dining-chair', width: 0.45, depth: 0.5, height: 0.9, position: { x: -3.0, z: -0.45 }, rotation: 0 }),
    item({ id: 'chair-n2', type: 'dining-chair', width: 0.45, depth: 0.5, height: 0.9, position: { x: -2.0, z: -0.45 }, rotation: 0 }),
    item({ id: 'chair-s1', type: 'dining-chair', width: 0.45, depth: 0.5, height: 0.9, position: { x: -3.0, z: 1.45 }, rotation: SOUTH }),
    item({ id: 'chair-s2', type: 'dining-chair', width: 0.45, depth: 0.5, height: 0.9, position: { x: -2.0, z: 1.45 }, rotation: SOUTH }),
    // Living room: a sofa facing the TV, a bookshelf, a lamp.
    item({ id: 'sofa', type: 'sofa', width: 2.0, depth: 0.9, height: 0.8, position: { x: 1.8, z: -3.0 }, rotation: 0, sofaShape: 'standard' }),
    item({ id: 'tv', type: 'tv', width: 1.5, depth: 0.4, height: 0.5, position: { x: 1.8, z: 0.3 }, rotation: SOUTH }),
    item({ id: 'bookshelf', type: 'bookshelf', width: 1.0, depth: 0.35, height: 1.8, position: { x: 1.5, z: 3.6 }, rotation: SOUTH }),
    item({ id: 'lamp', type: 'floor-lamp', width: 0.3, depth: 0.3, height: 1.6, position: { x: 0.5, z: -3.5 }, rotation: 0 }),
    // A desk and its chair in the living room's corner.
    item({ id: 'desk', type: 'desk', width: 1.2, depth: 0.6, height: 0.75, position: { x: 3.0, z: 3.6 }, rotation: SOUTH }),
    item({ id: 'desk-chair', type: 'office-chair', width: 0.55, depth: 0.55, height: 1.0, position: { x: 3.0, z: 2.75 }, rotation: 0 }),
    // The stairs climb toward the north.
    item({ id: 'stairs', type: 'stairs', width: 1.2, depth: 2.4, height: 3.0, position: { x: 4.2, z: 0.6 }, rotation: SOUTH }),
    // Openings.
    door('front-door', -1.5, 4, SOUTH),
    door('door-living', 0, -1.2, WEST_WALL),
    window_('w-kitchen', -2.5, -4, NORTH),
    window_('w-dining', -5, 0.5, WEST_WALL),
    window_('w-living-n', 2.0, -4, NORTH),
    window_('w-living-e', 5, -2.5, EAST_WALL),
  ];
}

export function groundWalls(): InteriorWall[] {
  return [wall('g-mid', 0, -4, 0, 4)];
}

/** The upper storey: a hall along the east wall, a bedroom, the bathroom and the children's room off it. */
export function upperItems(): FurnitureItem[] {
  return [
    item({ id: 'bed', type: 'bed', width: 1.6, depth: 2.0, height: 0.6, position: { x: -3.9, z: -2.5 }, rotation: WEST_WALL }),
    item({ id: 'wardrobe', type: 'wardrobe', width: 1.2, depth: 0.6, height: 2.0, position: { x: 0.5, z: -3.6 }, rotation: 0 }),
    item({ id: 'bed-lamp', type: 'lamp', width: 0.3, depth: 0.3, height: 0.5, position: { x: -4.6, z: -3.6 }, rotation: 0 }),
    item({ id: 'toilet', type: 'toilet', width: 0.4, depth: 0.7, height: 0.8, position: { x: 1.6, z: -0.6 }, rotation: 0 }),
    item({ id: 'shower', type: 'shower', width: 0.9, depth: 0.9, height: 2.0, position: { x: -0.4, z: -0.45 }, rotation: 0 }),
    item({ id: 'basin', type: 'bathroom-sink', width: 0.6, depth: 0.45, height: 0.85, position: { x: 0.6, z: -0.75 }, rotation: 0 }),
    item({ id: 'kid-bed-1', type: 'single-bed', width: 0.9, depth: 2.0, height: 0.5, position: { x: -3.9, z: 1.7 }, rotation: WEST_WALL }),
    item({ id: 'kid-bed-2', type: 'single-bed', width: 0.9, depth: 2.0, height: 0.5, position: { x: -3.9, z: 3.2 }, rotation: WEST_WALL }),
    item({ id: 'toys', type: 'toy-box', width: 0.8, depth: 0.5, height: 0.5, position: { x: 1.0, z: 3.6 }, rotation: SOUTH }),
    door('door-bed', 3, -2.5, EAST_WALL),
    door('door-bath', 3, 0, EAST_WALL),
    door('door-kids', 3, 2.5, EAST_WALL),
    window_('w-bed', -1, -4, NORTH),
    window_('w-bath', -5, 0, WEST_WALL),
    window_('w-kids', -1, 4, SOUTH),
  ];
}

export function upperWalls(): InteriorWall[] {
  return [wall('u-hall', 3, -4, 3, 4), wall('u-a', -5, -1, 3, -1), wall('u-b', -5, 1, 3, 1)];
}

/** The well-planned family house: 10 m by 8 m, two storeys. */
export function familyHouse(overrides: Partial<RoomLayout> = {}): RoomLayout {
  return makeLayout({
    width: 10,
    height: 8,
    floors: [
      makeFloor({ id: 'ground', items: groundItems(), interiorWalls: groundWalls() }),
      makeFloor({ id: 'upper', name: 'First Floor', items: upperItems(), interiorWalls: upperWalls() }),
    ],
    ...overrides,
  });
}

/** The family house with its storeys' items changed by `edit`. */
export function spoilt(edit: (floors: { ground: FurnitureItem[]; upper: FurnitureItem[]; groundWalls: InteriorWall[]; upperWalls: InteriorWall[] }) => void): RoomLayout {
  const floors = { ground: groundItems(), upper: upperItems(), groundWalls: groundWalls(), upperWalls: upperWalls() };
  edit(floors);
  return makeLayout({
    width: 10,
    height: 8,
    floors: [
      makeFloor({ id: 'ground', items: floors.ground, interiorWalls: floors.groundWalls }),
      makeFloor({ id: 'upper', name: 'First Floor', items: floors.upper, interiorWalls: floors.upperWalls }),
    ],
  });
}

export function without(items: FurnitureItem[], ...ids: string[]): void {
  for (const id of ids) {
    const at = items.findIndex((it) => it.id === id);
    if (at >= 0) items.splice(at, 1);
  }
}

export function moved(items: FurnitureItem[], id: string, patch: Partial<FurnitureItem>): void {
  const at = items.findIndex((it) => it.id === id);
  items[at] = { ...items[at]!, ...patch };
}

export function resident(id: string, age: number, traits: Resident['traits'] = []): Resident {
  return { id, nameKey: `name-${id}`, age, traits };
}

/** A family of four: two adults (one works from home), two children. */
export function familyCommission(overrides: Partial<Commission> = {}): Commission {
  return {
    id: 'c-42-2',
    seed: 42,
    level: 2,
    householdKey: 'household-test',
    residents: [resident('r0', 38, ['worksFromHome']), resident('r1', 36, ['cook']), resident('r2', 9, ['child']), resident('r3', 6, ['child'])],
    lot: { kind: 'starter', width: 10, depth: 8, floors: 2 },
    budget: 60000,
    fee: 5000,
    wishes: [],
    ...overrides,
  };
}

/** One room with everything in it and no door at all (the reviewer's doorless shed). */
export function shed(): RoomLayout {
  // One room: beds, toilet, shower, kitchen, table, tv, 2 windows, no inner walls, no doors at all
  const items: FurnitureItem[] = [
    item({ id: 'bed', type: 'bed', width: 1.6, depth: 2.0, height: 0.6, position: { x: -2.5, z: -1.8 }, rotation: 0 }),
    item({ id: 'kb1', type: 'single-bed', width: 0.9, depth: 2.0, height: 0.5, position: { x: -0.5, z: -1.8 }, rotation: 0 }),
    item({ id: 'kb2', type: 'single-bed', width: 0.9, depth: 2.0, height: 0.5, position: { x: 0.7, z: -1.8 }, rotation: 0 }),
    item({ id: 'toilet', type: 'toilet', width: 0.4, depth: 0.7, height: 0.8, position: { x: 2.4, z: -2.4 }, rotation: 0 }),
    item({ id: 'shower', type: 'shower', width: 0.9, depth: 0.9, height: 2, position: { x: 3.4, z: -2.4 }, rotation: 0 }),
    item({ id: 'shower2', type: 'shower', width: 0.9, depth: 0.9, height: 2, position: { x: 3.4, z: -0.6 }, rotation: -Math.PI / 2 }),
    item({ id: 'fridge', type: 'fridge', width: 0.7, depth: 0.7, height: 1.8, position: { x: -3.4, z: 2.4 }, rotation: Math.PI }),
    item({ id: 'stove', type: 'stove', width: 0.7, depth: 0.65, height: 0.9, position: { x: -2.6, z: 2.4 }, rotation: Math.PI }),
    item({ id: 'counter', type: 'counter', width: 2.0, depth: 0.6, height: 0.9, position: { x: -1.2, z: 2.4 }, rotation: Math.PI }),
    item({ id: 'table', type: 'dining-table', width: 1.6, depth: 0.9, height: 0.75, position: { x: 1.5, z: 1.0 }, rotation: 0 }),
    item({ id: 'c1', type: 'dining-chair', width: 0.45, depth: 0.5, height: 0.9, position: { x: 1.0, z: 0.05 }, rotation: 0 }),
    item({ id: 'c2', type: 'dining-chair', width: 0.45, depth: 0.5, height: 0.9, position: { x: 2.0, z: 0.05 }, rotation: 0 }),
    item({ id: 'c3', type: 'dining-chair', width: 0.45, depth: 0.5, height: 0.9, position: { x: 1.0, z: 1.95 }, rotation: Math.PI }),
    item({ id: 'c4', type: 'dining-chair', width: 0.45, depth: 0.5, height: 0.9, position: { x: 2.0, z: 1.95 }, rotation: Math.PI }),
    item({ id: 'sofa', type: 'sofa', width: 2.0, depth: 0.9, height: 0.8, position: { x: -1.5, z: 0.3 }, rotation: 0, sofaShape: 'standard' }),
    item({ id: 'tv', type: 'tv', width: 1.5, depth: 0.4, height: 0.5, position: { x: -1.5, z: 1.4 }, rotation: Math.PI }),
    item({ id: 'toys', type: 'toy-box', width: 0.8, depth: 0.5, height: 0.5, position: { x: 3.4, z: 2.6 }, rotation: Math.PI }),
    item({ id: 'desk', type: 'desk', width: 1.2, depth: 0.6, height: 0.75, position: { x: 3.6, z: 1.2 }, rotation: -Math.PI / 2 }),
    item({ id: 'dchair', type: 'office-chair', width: 0.55, depth: 0.55, height: 1, position: { x: 2.8, z: 1.2 }, rotation: Math.PI / 2 }),
    window_('w1', -1, -3, 0), window_('w2', 1, 3, Math.PI),
  ];
  return makeLayout({ width: 8, height: 6, floors: [makeFloor({ id: 'ground', items })] });
}

/** Four storeys of 24 m by 18 m, 42 things a storey (the reviewer's big house). */
export function big(): RoomLayout {
  // 4 storeys, 150 items, big footprint.
  const floors = [] as ReturnType<typeof makeFloor>[];
  const n = 4;
  for (let f = 0; f < n; f++) {
    const items: FurnitureItem[] = [];
    const types = ['bed', 'sofa', 'tv', 'bookshelf', 'toilet', 'shower', 'fridge', 'stove', 'counter', 'dining-table', 'dining-chair', 'desk', 'office-chair', 'floor-lamp', 'wardrobe', 'toy-box', 'single-bed', 'bathroom-sink'];
    let k = 0;
    for (let gx = 0; gx < 7; gx++) for (let gz = 0; gz < 6; gz++) {
      if (items.length >= 36) break;
      const t = types[k++ % types.length]!;
      items.push(item({ id: `f${f}-i${k}`, type: t, width: 0.9, depth: 0.7, height: 0.9, position: { x: -10 + gx * 3, z: -8 + gz * 3 }, rotation: (k % 4) * Math.PI / 2 }));
    }
    for (let d = 0; d < 6; d++) items.push(door(`f${f}-d${d}`, -9 + d * 3, -1, 0));
    if (f < n - 1) items.push(item({ id: `f${f}-stairs`, type: 'stairs', width: 1.2, depth: 2.4, height: 3, position: { x: 10, z: 6 }, rotation: Math.PI }));
    if (f === 0) items.push(door('front', 0, 9, Math.PI));
    const walls = [wall(`f${f}-w1`, -12, -1, 12, -1), wall(`f${f}-w2`, 0, -9, 0, -1), wall(`f${f}-w3`, -6, -1, -6, 9), wall(`f${f}-w4`, 6, -1, 6, 9)];
    floors.push(makeFloor({ id: `fl${f}`, items, interiorWalls: walls }));
  }
  return makeLayout({ width: 24, height: 18, floors });
}


/** The reviewer's grid house: `storeys` storeys of W by D metres, `perFloor` things each, partitions optional. */
export function gridHouse(storeys: number, perFloor: number, W: number, D: number, withWalls: boolean): RoomLayout {
  const types = ['bed', 'sofa', 'tv', 'bookshelf', 'toilet', 'shower', 'fridge', 'stove', 'counter', 'dining-table', 'desk', 'floor-lamp', 'wardrobe', 'toy-box', 'single-bed', 'bathroom-sink', 'upright-piano', 'bathtub'];
  const floors: FloorLayout[] = [];
  for (let f = 0; f < storeys; f++) {
    const items: FurnitureItem[] = [];
    let k = 0;
    const cols = Math.ceil(Math.sqrt(perFloor * W / D));
    const rows = Math.ceil(perFloor / cols);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      if (items.length >= perFloor) break;
      const x = -W / 2 + 1 + (c + 0.5) * ((W - 4) / cols);
      const z = -D / 2 + 1 + (r + 0.5) * ((D - 2) / rows);
      if (x > W / 2 - 3.5 && Math.abs(z) < 3) continue;
      const t = types[k++ % types.length]!;
      items.push(item({ id: `f${f}-${k}`, type: t, width: 0.8, depth: 0.6, height: 0.9, position: { x, z }, rotation: ((k % 4) * Math.PI) / 2 }));
    }
    if (f < storeys - 1) items.push(item({ id: `f${f}-stairs`, type: 'stairs', width: 1.2, depth: 2.4, height: 3, position: { x: W / 2 - 1.5, z: 0 }, rotation: f % 2 ? 0 : Math.PI }));
    if (f === 0) { items.push(door('front', 0, D / 2, Math.PI)); for (let g = 0; g < 8; g++) items.push(item({ id: `g${g}`, type: ['garden-bench', 'bbq', 'picnic-table', 'sun-lounger'][g % 4]!, width: 1.2, depth: 0.8, height: 0.8, position: { x: -W / 2 + 2 + g * 2.5, z: D / 2 + 4 }, rotation: 0 })); }
    const walls = withWalls ? [wall(`w${f}a`, -W / 2, -1, W / 2 - 3.5, -1), wall(`w${f}b`, -W / 2 + W / 3, -1, -W / 2 + W / 3, D / 2)] : [];
    if (withWalls) items.push(door(`d${f}a`, -W / 4, -1, 0), door(`d${f}b`, W / 4, -1, 0), door(`d${f}c`, -W / 2 + W / 3, D / 4, Math.PI / 2));
    floors.push(makeFloor({ id: `fl${f}`, items, interiorWalls: walls }));
  }
  return makeLayout({ width: W, height: D, floors });
}
