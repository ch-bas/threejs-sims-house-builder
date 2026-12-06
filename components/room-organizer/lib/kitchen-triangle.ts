/**
 * The kitchen work triangle (#1108): a guideline, drawn on the editor's plan
 * only, never a collision. Pure.
 *
 * A kitchen is a detected room (`floorRooms`) with a sink, a hob and a fridge
 * standing in it. The triangle joins the middle of each one's front; each
 * leg should run 1.2–2.7 m and the three together 4.0–7.9 m. A one-wall
 * kitchen (the three in a line) or a galley (two runs facing each other)
 * can't make a proper triangle, so only the upper limits apply to them.
 *
 * Also checked: the aisle between two runs facing each other (or a run and
 * an island), at least 1.0 m and better 1.2 m; and appliance doors that
 * clash, opening into a unit or into another appliance's open door.
 *
 * Rooms come from `floorRooms`, so a storey past the 120-wall cut-off has no
 * kitchens here, as it has no detected rooms.
 */
import { isFigureItem } from './constants';
import { LOW_PROFILE_MAX_HEIGHT } from './footprint';
import { isWallHung } from './mount-band';
import { isWallMounted } from './opening-snap';
import { floorRooms, hasTooManyWalls } from './room-detect';
import { roomHolds } from './room-score';
import { itemsInZone, regionShape } from './zones';
import type { KeepOutBuilding } from './floor-keep-out';
import type { FurnitureItem, RoomLayout, Vec2 } from './types';

export const LEG_MIN = 1.2;
export const LEG_MAX = 2.7;
export const TOTAL_MIN = 4.0;
export const TOTAL_MAX = 7.9;
/** An aisle narrower than this is too narrow to work in. */
export const AISLE_MIN = 1.0;
/** An aisle this wide or wider lets two people pass. */
export const AISLE_GOOD = 1.2;

export type TriangleCorner = 'sink' | 'hob' | 'fridge';
const SINKS: ReadonlySet<string> = new Set(['kitchen-sink']);
const HOBS: ReadonlySet<string> = new Set(['stove']);
const FRIDGES: ReadonlySet<string> = new Set(['fridge', 'american-fridge']);

/** Kitchen units that make a run: what an aisle lies between. */
const RUN_TYPES: ReadonlySet<string> = new Set([
  'kitchen-sink', 'stove', 'fridge', 'american-fridge', 'dishwasher', 'counter', 'corner-counter', 'oven-tower', 'kitchen-island',
]);
/** What a kitchen is told by: a storey with none of these has no kitchen to check. */
const KITCHEN_FIXTURES: ReadonlySet<string> = new Set([...SINKS, ...HOBS, ...FRIDGES, 'oven-tower']);
/** Units whose backs lie this close to one line (m), and this close side to side (m), are one run: a deeper fridge stays in its run. */
const RUN_LINE = 0.05;
const RUN_JOIN = 1;
/** Units with no front of their own: an aisle lies on any side of them. */
const ISLANDS: ReadonlySet<string> = new Set(['kitchen-island']);

/**
 * How far an appliance's door reaches out from its front when open (m), by
 * type; a share of its width for a side-hung door, else a fixed drop-down.
 */
const DOOR_REACH: Readonly<Record<string, (item: FurnitureItem) => number>> = {
  fridge: (item) => item.width,
  'american-fridge': (item) => item.width / 2,
  dishwasher: () => 0.6,
  stove: () => 0.5,
  'oven-tower': () => 0.5,
};

/** Units this nearly parallel (|cos|) count as facing the same or the opposite way. */
const PARALLEL = 0.95;
/** Two runs face each other across an aisle no wider than this (m). */
const AISLE_MAX = 2.0;
/** Runs must overlap this much side to side (m) for the gap between them to be an aisle. */
const AISLE_OVERLAP = 0.3;
/** Three fronts this close to one line (m) are a one-wall kitchen. */
const ONE_WALL_OFFSET = 0.5;
/** A footprint this far inside, or less, doesn't clash (flush isn't a clash). */
const FLUSH = 0.01;

export type KitchenShape = 'standard' | 'one-wall' | 'galley';

export interface TriangleLeg {
  from: TriangleCorner;
  to: TriangleCorner;
  length: number;
  /** Under the minimum (not checked on a one-wall or galley kitchen), over the maximum, or fine. */
  verdict: 'short' | 'long' | 'ok';
}

export interface KitchenAisle {
  /** The two faces' middles: the plan draws the aisle between them. */
  a: Vec2;
  b: Vec2;
  width: number;
  verdict: 'narrow' | 'tight' | 'ok';
}

export interface KitchenClash {
  /** The appliance whose door can't open freely. */
  itemId: string;
  /** What it opens into: another piece, or another appliance's open door. */
  withId: string;
  withDoor: boolean;
  at: Vec2;
}

export interface KitchenCheck {
  /** Where the room is: for framing, and its name. */
  anchor: Vec2;
  /** What it lacks for a triangle; empty when it has all three. */
  missing: TriangleCorner[];
  triangle: {
    points: Readonly<Record<TriangleCorner, Vec2>>;
    ids: Readonly<Record<TriangleCorner, string>>;
    legs: TriangleLeg[];
    total: number;
    totalVerdict: 'short' | 'long' | 'ok';
    shape: KitchenShape;
  } | null;
  aisles: KitchenAisle[];
  clashes: KitchenClash[];
}

type Placed = FurnitureItem & { position: Vec2 };

/** The way a unit faces in plan: its local +Z, (sin r, cos r). */
function frontOf(item: Placed): Vec2 {
  const r = item.rotation ?? 0;
  return { x: Math.sin(r), z: Math.cos(r) };
}

/** The middle of a unit's front edge: where the cook stands at it. */
export function frontCentre(item: Placed): Vec2 {
  const front = frontOf(item);
  return { x: item.position.x + front.x * (item.depth / 2), z: item.position.z + front.z * (item.depth / 2) };
}

function distance(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/** The corners of a rectangle in the item's frame, from local x0..x1 (across) and z0..z1 (out of its front), world metres. */
function localRect(item: Placed, x0: number, x1: number, z0: number, z1: number): Vec2[] {
  const r = item.rotation ?? 0;
  const ax = { x: Math.cos(r), z: -Math.sin(r) };
  const az = frontOf(item);
  const at = (x: number, z: number): Vec2 => ({ x: item.position.x + ax.x * x + az.x * z, z: item.position.z + ax.z * x + az.z * z });
  return [at(x0, z0), at(x1, z0), at(x1, z1), at(x0, z1)];
}

function footprint(item: Placed, inset = 0): Vec2[] {
  return localRect(item, -item.width / 2 + inset, item.width / 2 - inset, -item.depth / 2 + inset, item.depth / 2 - inset);
}

/** Whether two convex polygons overlap (separating axes); touching doesn't count. */
function overlaps(a: readonly Vec2[], b: readonly Vec2[]): boolean {
  for (const polygon of [a, b]) {
    for (let i = 0; i < polygon.length; i++) {
      const p = polygon[i]!;
      const q = polygon[(i + 1) % polygon.length]!;
      const nx = q.z - p.z;
      const nz = p.x - q.x;
      const pa = a.map((v) => v.x * nx + v.z * nz);
      const pb = b.map((v) => v.x * nx + v.z * nz);
      if (Math.max(...pa) <= Math.min(...pb) + 1e-9 || Math.max(...pb) <= Math.min(...pa) + 1e-9) return false;
    }
  }
  return true;
}

/** How far a unit reaches along a unit direction from its centre. */
function halfAlong(item: Placed, dir: Vec2): number {
  const r = item.rotation ?? 0;
  const ax = { x: Math.cos(r), z: -Math.sin(r) };
  const az = frontOf(item);
  return Math.abs(ax.x * dir.x + ax.z * dir.z) * (item.width / 2) + Math.abs(az.x * dir.x + az.z * dir.z) * (item.depth / 2);
}

/** Whether a piece stands on the floor in the way of a door: not on or in a wall, not flat, not a person. */
function standsInTheWay(item: FurnitureItem): boolean {
  return item.position !== undefined && !isFigureItem(item) && !isWallMounted(item.type) && !isWallHung(item.type) && item.height > LOW_PROFILE_MAX_HEIGHT;
}

function legVerdict(length: number, relaxed: boolean): TriangleLeg['verdict'] {
  if (length > LEG_MAX) return 'long';
  return !relaxed && length < LEG_MIN ? 'short' : 'ok';
}

/** The kitchen's shape from its three corners: in a line, two runs facing each other, or a true triangle. */
function shapeOf(units: readonly Placed[], points: readonly Vec2[]): KitchenShape {
  const [a, b, c] = points as [Vec2, Vec2, Vec2];
  const sides = [distance(a, b), distance(b, c), distance(c, a)];
  const longest = Math.max(...sides);
  const twiceArea = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
  if (longest === 0 || twiceArea / longest < ONE_WALL_OFFSET) return 'one-wall';
  const fronts = units.map(frontOf);
  const first = fronts[0]!;
  const dots = fronts.map((front) => front.x * first.x + front.z * first.z);
  if (dots.every((dot) => Math.abs(dot) >= PARALLEL) && dots.some((dot) => dot <= -PARALLEL)) return 'galley';
  return 'standard';
}

/** The three to join: one of each, the set with the shortest total. */
function pickCorners(items: readonly Placed[]): Record<TriangleCorner, Placed> | null {
  const sinks = items.filter((item) => SINKS.has(item.type)).slice(0, 4);
  const hobs = items.filter((item) => HOBS.has(item.type)).slice(0, 4);
  const fridges = items.filter((item) => FRIDGES.has(item.type)).slice(0, 4);
  let best: { total: number; set: Record<TriangleCorner, Placed> } | null = null;
  for (const sink of sinks) {
    for (const hob of hobs) {
      for (const fridge of fridges) {
        const [s, h, f] = [frontCentre(sink), frontCentre(hob), frontCentre(fridge)];
        const total = distance(s, h) + distance(h, f) + distance(f, s);
        if (!best || total < best.total) best = { total, set: { sink, hob, fridge } };
      }
    }
  }
  return best?.set ?? null;
}

/**
 * The runs the units make: units facing the same way whose backs lie on
 * one line and touch side to side are one run; an island is a run of its
 * own. Each unit's run number.
 */
function runsOf(units: readonly Placed[]): number[] {
  const run = units.map((_unit, index) => index);
  const find = (index: number): number => {
    let root = index;
    while (run[root] !== root) root = run[root]!;
    return root;
  };
  for (let i = 0; i < units.length; i++) {
    const a = units[i]!;
    if (ISLANDS.has(a.type)) continue;
    const n = frontOf(a);
    const side = { x: -n.z, z: n.x };
    for (let j = i + 1; j < units.length; j++) {
      const b = units[j]!;
      if (ISLANDS.has(b.type)) continue;
      const m = frontOf(b);
      if (m.x * n.x + m.z * n.z < PARALLEL) continue;
      const lineA = a.position.x * n.x + a.position.z * n.z - a.depth / 2;
      const lineB = b.position.x * n.x + b.position.z * n.z - b.depth / 2;
      if (Math.abs(lineA - lineB) > RUN_LINE) continue;
      const aSide = a.position.x * side.x + a.position.z * side.z;
      const bSide = b.position.x * side.x + b.position.z * side.z;
      if (Math.abs(aSide - bSide) > a.width / 2 + halfAlong(b, side) + RUN_JOIN) continue;
      run[find(j)] = find(i);
    }
  }
  return units.map((_unit, index) => find(index));
}

/** The aisles between runs facing each other, or a run and an island: one per pair of runs, at its narrowest. */
export function kitchenAisles(items: readonly FurnitureItem[]): KitchenAisle[] {
  const units = items.filter((item): item is Placed => item.position !== undefined && RUN_TYPES.has(item.type));
  const runs = runsOf(units);
  const found = new Map<string, KitchenAisle>();
  units.forEach((a, ai) => {
    if (ISLANDS.has(a.type)) return;
    const n = frontOf(a);
    const side = { x: -n.z, z: n.x };
    units.forEach((b, bi) => {
      if (runs[bi] === runs[ai]) return;
      // Facing back at a: its front points against a's.
      if (!ISLANDS.has(b.type)) {
        const facing = frontOf(b);
        if (facing.x * n.x + facing.z * n.z > -PARALLEL) return;
      }
      const along = (b.position.x - a.position.x) * n.x + (b.position.z - a.position.z) * n.z;
      const gap = along - a.depth / 2 - halfAlong(b, n);
      if (gap <= 0 || gap > AISLE_MAX) return;
      const aSide = a.position.x * side.x + a.position.z * side.z;
      const bSide = b.position.x * side.x + b.position.z * side.z;
      const bHalf = halfAlong(b, side);
      const lo = Math.max(aSide - a.width / 2, bSide - bHalf);
      const hi = Math.min(aSide + a.width / 2, bSide + bHalf);
      if (hi - lo < AISLE_OVERLAP) return;
      // Where on a's face the aisle is measured: the middle of the overlap.
      const shift = (lo + hi) / 2 - aSide;
      const face = { x: a.position.x + n.x * (a.depth / 2) + side.x * shift, z: a.position.z + n.z * (a.depth / 2) + side.z * shift };
      const other = { x: face.x + n.x * gap, z: face.z + n.z * gap };
      // One aisle per pair of runs, from whichever side it was found: its narrowest stretch.
      const key = [runs[ai]!, runs[bi]!].sort((x, y) => x - y).join('|');
      const kept = found.get(key);
      if (kept && kept.width <= gap) return;
      const verdict = gap < AISLE_MIN ? 'narrow' : gap < AISLE_GOOD ? 'tight' : 'ok';
      found.set(key, { a: face, b: other, width: gap, verdict });
    });
  });
  return [...found.values()];
}

/** Appliance doors that open into another piece, or into another appliance's open door. */
export function kitchenClashes(items: readonly FurnitureItem[]): KitchenClash[] {
  const placed = items.filter((item): item is Placed => item.position !== undefined);
  const openers = placed
    .filter((item) => Object.hasOwn(DOOR_REACH, item.type))
    .map((item) => {
      const reach = DOOR_REACH[item.type]!(item);
      const half = item.depth / 2;
      return { item, zone: localRect(item, -item.width / 2 + FLUSH, item.width / 2 - FLUSH, half + FLUSH, half + reach - FLUSH) };
    });
  const clashes: KitchenClash[] = [];
  const seen = new Set<string>();
  for (const { item, zone } of openers) {
    for (const other of placed) {
      if (other === item || !standsInTheWay(other)) continue;
      if (!overlaps(zone, footprint(other, FLUSH))) continue;
      clashes.push({ itemId: item.id, withId: other.id, withDoor: false, at: frontCentre(item) });
    }
    for (const opener of openers) {
      if (opener.item === item) continue;
      const key = [item.id, opener.item.id].sort().join('|');
      if (seen.has(key) || !overlaps(zone, opener.zone)) continue;
      seen.add(key);
      clashes.push({ itemId: item.id, withId: opener.item.id, withDoor: true, at: frontCentre(item) });
    }
  }
  return clashes;
}

/**
 * Whether a room is a kitchen: a sink, a hob and a fridge in it, or the
 * fixtures the room scores ask of a kitchen. The access check's route to a
 * kitchen (#1107) asks the same.
 */
export function isKitchenRoom(items: readonly Pick<FurnitureItem, 'type'>[]): boolean {
  const has = (types: ReadonlySet<string>): boolean => items.some((item) => types.has(item.type));
  return (has(SINKS) && has(HOBS) && has(FRIDGES)) || roomHolds('kitchen', items);
}

/** Every kitchen on a storey, checked. A room is a kitchen with a sink, hob and fridge in it, or when its fixtures make it one. */
export function checkKitchens(layout: RoomLayout, floorIndex: number): KitchenCheck[] {
  const floor = layout.floors[floorIndex];
  if (!floor || hasTooManyWalls(floor)) return [];
  // No sink, hob or fridge on the storey: no kitchen, and no rooms to detect for one.
  if (!floor.items.some((item) => KITCHEN_FIXTURES.has(item.type))) return [];
  const checks: KitchenCheck[] = [];
  for (const room of floorRooms(layout as KeepOutBuilding, floorIndex)) {
    const inRoom = itemsInZone(regionShape(room), floor.items) as Placed[];
    const has = (types: ReadonlySet<string>): boolean => inRoom.some((item) => types.has(item.type));
    const missing = (['sink', 'hob', 'fridge'] as const).filter((corner) => !has(corner === 'sink' ? SINKS : corner === 'hob' ? HOBS : FRIDGES));
    if (missing.length > 0 && !isKitchenRoom(inRoom)) continue;
    const corners = missing.length === 0 ? pickCorners(inRoom) : null;
    let triangle: KitchenCheck['triangle'] = null;
    if (corners) {
      const points = { sink: frontCentre(corners.sink), hob: frontCentre(corners.hob), fridge: frontCentre(corners.fridge) };
      const shape = shapeOf([corners.sink, corners.hob, corners.fridge], [points.sink, points.hob, points.fridge]);
      const relaxed = shape !== 'standard';
      const legs = ([['sink', 'hob'], ['hob', 'fridge'], ['fridge', 'sink']] as const).map(([from, to]) => {
        const length = distance(points[from], points[to]);
        return { from, to, length, verdict: legVerdict(length, relaxed) };
      });
      const total = legs.reduce((sum, leg) => sum + leg.length, 0);
      const totalVerdict = total > TOTAL_MAX ? 'long' : !relaxed && total < TOTAL_MIN ? 'short' : 'ok';
      triangle = { points, ids: { sink: corners.sink.id, hob: corners.hob.id, fridge: corners.fridge.id }, legs, total, totalVerdict, shape };
    }
    checks.push({ anchor: room.anchor, missing, triangle, aisles: kitchenAisles(inRoom), clashes: kitchenClashes(inRoom) });
  }
  return checks;
}

/** Whether a kitchen check has anything outside the guideline. */
export function kitchenHasIssues(check: KitchenCheck): boolean {
  return (
    (check.triangle !== null && (check.triangle.totalVerdict !== 'ok' || check.triangle.legs.some((leg) => leg.verdict !== 'ok'))) ||
    check.aisles.some((aisle) => aisle.verdict === 'narrow') ||
    check.clashes.length > 0
  );
}

const kitchenCache = new WeakMap<RoomLayout, Map<number, KitchenCheck[]>>();

/** `checkKitchens`, kept while the layout is the same object: the plan asks on every repaint. */
export function storeyKitchens(layout: RoomLayout, floorIndex: number): KitchenCheck[] {
  let byFloor = kitchenCache.get(layout);
  if (!byFloor) {
    byFloor = new Map();
    kitchenCache.set(layout, byFloor);
  }
  let checks = byFloor.get(floorIndex);
  if (!checks) {
    checks = checkKitchens(layout, floorIndex);
    byFloor.set(floorIndex, checks);
  }
  return checks;
}
