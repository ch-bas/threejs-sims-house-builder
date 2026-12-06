/**
 * Free stacking (#1115): small decor resting on a table, counter, shelf or
 * windowsill. An item that rests carries `restsOn` (its parent's id) and,
 * on a piece with several shelves, `restLevel` (absent = the top). Its
 * height is derived, never stored: the parent's surface at that level, from
 * the per-type table below (like `lib/seat-surface.ts`). So a resized table
 * lifts what stands on it and an old save, which has neither field, loads
 * as it always did.
 *
 * One level deep: a surface never rests on anything and a stackable item is
 * never a surface. The reducer owns the rules (`settleRests`): a moved or
 * turned parent carries its children, a removed one drops them to the
 * floor, a child moved off its parent lands on whatever surface is under it
 * or on the floor, all in the same step as the edit, so undo is one step.
 */

import { clampToFootprint, isInsideBuilding, type FootprintBuilding } from './footprint';
import { windowSillHeight } from './street';
import type { FurnitureItem, Vec2 } from './types';

/** Small decor that may stand on a surface, while it is no taller than `STACKABLE_MAX_HEIGHT`. */
const STACKABLE_TYPES: ReadonlySet<string> = new Set([
  'computer', 'lamp', 'plant', 'books', 'candles', 'flowerpot', 'wifi', 'router', 'vase', 'cactus',
]);
/** Taller than this, it is floor furniture (a standard lamp, a floor plant), whatever its type. */
export const STACKABLE_MAX_HEIGHT = 0.6;
/** Nothing stands so tall on a surface that it comes this close to the storey's ceiling. */
export const CEILING_MARGIN = 0.05;
/** At least this share of a child's footprint is on its surface, and its centre too. */
const MOSTLY_ON = 0.6;

type LevelItem = Pick<FurnitureItem, 'type' | 'width' | 'depth' | 'height'> & Partial<Pick<FurnitureItem, 'sillHeight'>>;
/** A patch of a level in the parent's own frame (unmirrored), where things stand. */
interface Area {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}
/** One level things stand on: its height above the floor, the room up to the board over it, and where on it. */
interface Level {
  height: number;
  clear: number;
  areas: readonly Area[];
}
type LevelsOf = (item: LevelItem) => Level[];

const whole = ({ width: w, depth: d }: LevelItem): Area => ({ x0: -w / 2, x1: w / 2, z0: -d / 2, z1: d / 2 });
const top: LevelsOf = (item) => [{ height: item.height, clear: Infinity, areas: [whole(item)] }];

/**
 * builders-storage.ts: four boards a quarter of the height apart, 0.05 h
 * thick and 0.9 w by 0.9 d, before a back panel 0.1 d deep. The sides stand
 * on past the fourth board, but there is no board at the top.
 */
const bookshelf: LevelsOf = ({ width: w, depth: d, height: h }) =>
  [0, 1, 2, 3].map((i) => ({
    height: (h / 4) * i + h * 0.05,
    clear: i < 3 ? h / 4 - h * 0.05 : Infinity,
    areas: [{ x0: -w * 0.45, x1: w * 0.45, z0: -d * 0.4, z1: d * 0.45 }],
  }));
/** builders-bedroom-ii.ts: four 2.2 cm boards on the leaning rails, each from the back to the rails, so deeper further down. */
const ladderShelf: LevelsOf = ({ width: w, depth: d, height: h }) => {
  const ys = [0.28, 0.66, 1.04, 1.42].map((f) => (f / 1.8) * h);
  const railZ = (y: number) => d / 2 - 0.03 - ((d - 0.06) * y) / (h - 0.01);
  return ys.map((y, i) => {
    const next = ys[i + 1];
    return {
      height: y + 0.011,
      clear: next === undefined ? Infinity : next - y - 0.022,
      areas: [{ x0: -(w - 0.06) / 2, x1: (w - 0.06) / 2, z0: -d / 2 + 0.01, z1: railZ(y) + 0.015 }],
    };
  });
};
/** builders-bedroom-ii.ts: the cubes the builder fills (fabric bins, books), as column,row; they hold nothing more. */
const CUBES_FILLED: ReadonlySet<string> = new Set(['0,0', '2,0', '1,1', '0,2', '2,2', '1,0']);
/** builders-bedroom-ii.ts: cubes about 37 cm square between 1.5 cm boards, in a 3.5 cm frame with a top board. */
const cubeShelving: LevelsOf = (item) => {
  const { width: w, depth: d, height: h } = item;
  const cols = Math.max(1, Math.round(w / 0.37));
  const rows = Math.max(1, Math.round(h / 0.37));
  const cellW = (w - 0.035 * 2 - 0.015 * (cols - 1)) / cols;
  const cellH = (h - 0.035 * 2 - 0.015 * (rows - 1)) / rows;
  const levels = Array.from({ length: rows }, (_, r): Level => {
    const areas: Area[] = [];
    for (let c = 0; c < cols; c += 1) {
      if (CUBES_FILLED.has(`${c},${r}`)) continue;
      const x0 = -w / 2 + 0.035 + c * (cellW + 0.015);
      areas.push({ x0, x1: x0 + cellW, z0: -d / 2 + 0.007, z1: d / 2 });
    }
    return { height: 0.035 + r * (cellH + 0.015), clear: cellH, areas };
  });
  return [...levels, ...top(item)];
};
/** builders-bedroom-ii.ts: the vanity's top board, under its mirror. */
const vanity: LevelsOf = (item) => [{ height: Math.min(0.77, item.height * 0.53), clear: Infinity, areas: [whole(item)] }];
/** builders-hearth.ts: the mantel shelf, from the wall out over the surround (0.72 d + 6 cm). */
const mantel: LevelsOf = ({ width: w, depth: d, height: h }) => [
  { height: h, clear: Infinity, areas: [{ x0: -w / 2, x1: w / 2, z0: -d / 2, z1: -d / 2 + Math.min(d, d * 0.72 + 0.06) }] },
];
/**
 * builders-structure.ts `addOutsideSill`: the sill board under the window's
 * hole, 8 cm wider than the window and 2.2 times its depth across the wall.
 * The opening above it is the room to stand in. A reveal's lining (#758)
 * doesn't count: it is 3D only and depends on the quality tier, and a rest
 * must mean the same on every device.
 */
const sill: LevelsOf = (item) => [
  {
    height: windowSillHeight(item),
    clear: item.height,
    areas: [{ x0: -(item.width + 0.08) / 2, x1: (item.width + 0.08) / 2, z0: -item.depth * 1.1, z1: item.depth * 1.1 }],
  },
];

const SURFACE_LEVELS: Readonly<Record<string, LevelsOf>> = {
  // Tables and desks: the top board is the item's top.
  desk: top, 'dining-table': top, table: top, 'side-table': top, 'coffee-table': top,
  'round-dining-table': top, 'bistro-table': top, 'console-table': top, 'farmhouse-table': top,
  'glass-coffee-table': top, 'bar-table': top,
  // Worktops and cabinets.
  counter: top, 'kitchen-island': top, 'corner-counter': top, nightstand: top, dresser: top,
  'chest-of-drawers': top, sideboard: top, 'shoe-cabinet': top, cabinet: top, 'filing-cabinet': top,
  'blanket-box': top, 'toy-box': top, 'wine-rack': top,
  fireplace: mantel,
  'vanity-table': vanity,
  bookshelf,
  'ladder-shelf': ladderShelf,
  'cube-shelving': cubeShelving,
  window: sill,
};

const EPS = 1e-6;

function levelsOf(item: LevelItem): Level[] | null {
  return Object.hasOwn(SURFACE_LEVELS, item.type) ? SURFACE_LEVELS[item.type]!(item) : null;
}

/** Whether the item is small decor that may stand on a surface: its type, and no taller than `STACKABLE_MAX_HEIGHT`. */
export function isStackable(item: Pick<FurnitureItem, 'type' | 'height'>): boolean {
  return STACKABLE_TYPES.has(item.type) && item.height <= STACKABLE_MAX_HEIGHT + EPS;
}

/** Whether things may stand on the item (a surface type, not itself resting on something). */
export function isStackSurface(item: Pick<FurnitureItem, 'type'> & Partial<Pick<FurnitureItem, 'restsOn'>>): boolean {
  return item.restsOn === undefined && Object.hasOwn(SURFACE_LEVELS, item.type);
}

/** The heights things stand at on the item, above its floor, bottom to top; empty for anything else. */
export function surfaceLevels(item: LevelItem): readonly number[] {
  return levelsOf(item)?.map((level) => level.height) ?? [];
}

/** The level a child stands on: its `restLevel` while that is a level below the top, else the top. */
export function restLevelIndex(child: Pick<FurnitureItem, 'restLevel'>, levelCount: number): number {
  const level = child.restLevel;
  return level !== undefined && Number.isInteger(level) && level >= 0 && level < levelCount - 1 ? level : levelCount - 1;
}

/** What a rest answers to beyond its surface: the storey's ceiling and, on a sill, the building's walls. */
export interface StackRoom {
  /** The storey's floor-to-floor height: nothing on a surface comes within `CEILING_MARGIN` of it. */
  storeyHeight?: number | undefined;
  /** The footprint: a sill holds only what stands inside the building, never out over the garden. */
  building?: FootprintBuilding | undefined;
}

/** Whether `child` has room on the level: under the board above it, and under the ceiling. */
function fitsLevel(child: Pick<FurnitureItem, 'height'>, level: Level, room: StackRoom | undefined): boolean {
  if (child.height > level.clear + EPS) return false;
  return room?.storeyHeight === undefined || level.height + child.height <= room.storeyHeight - CEILING_MARGIN + EPS;
}

/** `at` in the parent's own frame (Three's RY convention, as the meshes turn). */
function local(parent: FurnitureItem, at: Vec2): Vec2 {
  const position = parent.position ?? { x: 0, z: 0 };
  const rotation = parent.rotation ?? 0;
  const dx = at.x - position.x;
  const dz = at.z - position.z;
  return { x: dx * Math.cos(rotation) - dz * Math.sin(rotation), z: dx * Math.sin(rotation) + dz * Math.cos(rotation) };
}

/** Whether a child centred at `at` is on one of the level's areas: its centre, and at least `MOSTLY_ON` of its footprint. */
function onLevel(child: Pick<FurnitureItem, 'width' | 'depth' | 'rotation'>, at: Vec2, parent: FurnitureItem, level: Level): boolean {
  const p = local(parent, at);
  // A mirrored parent is its builder's mesh flipped in x.
  const x = parent.mirrored ? -p.x : p.x;
  const turn = (child.rotation ?? 0) - (parent.rotation ?? 0);
  const cos = Math.abs(Math.cos(turn));
  const sin = Math.abs(Math.sin(turn));
  const hx = (child.width * cos + child.depth * sin) / 2;
  const hz = (child.width * sin + child.depth * cos) / 2;
  return level.areas.some((area) => {
    if (x < area.x0 - EPS || x > area.x1 + EPS || p.z < area.z0 - EPS || p.z > area.z1 + EPS) return false;
    const ox = Math.max(0, Math.min(x + hx, area.x1) - Math.max(x - hx, area.x0));
    const oz = Math.max(0, Math.min(p.z + hz, area.z1) - Math.max(p.z - hz, area.z0));
    return ox * oz >= MOSTLY_ON * 4 * hx * hz - EPS;
  });
}

/**
 * Whether a child centred at `at` stands on level `index` of the parent: a
 * stackable item on a surface, with room under the board above and under
 * the ceiling, mostly on the level's board (a cube with a bin in it holds
 * nothing), and on a sill only inside the building.
 */
export function restsAt(child: FurnitureItem, at: Vec2, parent: FurnitureItem, index: number, room?: StackRoom): boolean {
  if (parent.id === child.id || !parent.position || !isStackSurface(parent) || !isStackable(child)) return false;
  const level = levelsOf(parent)?.[index];
  if (!level || !fitsLevel(child, level, room) || !onLevel(child, at, parent, level)) return false;
  return parent.type !== 'window' || !room?.building || isInsideBuilding(room.building, at.x, at.z);
}

/** Whether a child centred at `at` stands on any level of the parent. */
export function standsOn(child: FurnitureItem, at: Vec2, parent: FurnitureItem, room?: StackRoom): boolean {
  return surfaceLevels(parent).some((_, index) => restsAt(child, at, parent, index, room));
}

const indexCache = new WeakMap<readonly FurnitureItem[], Map<string, FurnitureItem>>();

function byId(items: readonly FurnitureItem[]): Map<string, FurnitureItem> {
  let index = indexCache.get(items);
  if (!index) {
    index = new Map(items.map((item) => [item.id, item]));
    indexCache.set(items, index);
  }
  return index;
}

/** The surface the item rests on among `items` (its storey's), or null: none, gone, or not a surface. */
export function restingParent(item: Pick<FurnitureItem, 'id' | 'restsOn'>, items: readonly FurnitureItem[]): FurnitureItem | null {
  if (item.restsOn === undefined || item.restsOn === item.id) return null;
  const parent = byId(items).get(item.restsOn);
  return parent && parent.position && isStackSurface(parent) ? parent : null;
}

/** How high above its floor the item stands (#1115): its surface's level, or 0 on the floor. */
export function restElevation(item: Pick<FurnitureItem, 'id' | 'restsOn' | 'restLevel'>, items: readonly FurnitureItem[]): number {
  const parent = restingParent(item, items);
  if (!parent) return 0;
  const levels = surfaceLevels(parent);
  return levels[restLevelIndex(item, levels.length)] ?? 0;
}

/** Where an item comes to rest: the surface, the level index, its height above the floor, the centre. */
export interface RestSpot {
  on: string;
  level: number;
  height: number;
  at: Vec2;
}

/** The fields an item rests with on a spot (or on the floor: null). */
export function withRest<T extends FurnitureItem>(item: T, spot: Pick<RestSpot, 'on' | 'level'> | null, items?: readonly FurnitureItem[]): T {
  const { restsOn: _on, restLevel: _level, ...floor } = item;
  if (!spot) return item.restsOn === undefined && item.restLevel === undefined ? item : (floor as T);
  const parent = items ? byId(items).get(spot.on) : undefined;
  const count = parent ? surfaceLevels(parent).length : 0;
  const level = count > 0 && spot.level < count - 1 ? spot.level : undefined;
  if (item.restsOn === spot.on && item.restLevel === level) return item;
  return { ...floor, restsOn: spot.on, ...(level !== undefined ? { restLevel: level } : {}) } as T;
}

export interface SurfaceSearch {
  /** Keep this level on this parent when it is still under the item (a drag along one shelf). */
  keep?: { on: string; level: number } | undefined;
  /** Otherwise the level nearest this height (a carried child re-homed); else the top. */
  nearHeight?: number | undefined;
  /** The storey's ceiling and walls (`restsAt`). */
  room?: StackRoom | undefined;
}

/**
 * The surface under a child centred at `at`, top-down as the plan sees it:
 * of the surfaces it stands on, the highest. On one with shelves, the kept
 * level, else the level nearest `nearHeight`, else the highest it stands
 * on; always one it has room on. Null for the floor.
 */
export function surfaceUnder(child: FurnitureItem, at: Vec2, items: readonly FurnitureItem[], search: SurfaceSearch = {}): RestSpot | null {
  if (!isStackable(child)) return null;
  let best: RestSpot | null = null;
  for (const parent of items) {
    if (parent.id === child.id || !parent.position || !isStackSurface(parent)) continue;
    const heights = surfaceLevels(parent);
    const fits = heights.map((_, index) => index).filter((index) => restsAt(child, at, parent, index, search.room));
    if (fits.length === 0) continue;
    let level = fits[fits.length - 1]!;
    if (search.keep?.on === parent.id && fits.includes(search.keep.level)) level = search.keep.level;
    else if (search.nearHeight !== undefined) {
      const near = search.nearHeight;
      level = fits.reduce((a, b) => (Math.abs(heights[b]! - near) < Math.abs(heights[a]! - near) ? b : a));
    }
    const height = heights[level]!;
    if (!best || height > best.height) best = { on: parent.id, level, height, at };
  }
  return best;
}

export interface Ray {
  origin: { x: number; y: number; z: number };
  direction: { x: number; y: number; z: number };
}

/**
 * The surface the pointer's ray (world space) meets first, as the 3D view
 * sees it: every level of every surface is a plane at its height, and the
 * nearest hit the child stands on there wins. So pointing at the third
 * shelf of a bookshelf picks that shelf. `floorY` is the storey's floor in
 * world space. Null when the ray meets none: the floor.
 */
export function surfaceAlongRay(child: FurnitureItem, ray: Ray, floorY: number, items: readonly FurnitureItem[], room?: StackRoom): RestSpot | null {
  if (!isStackable(child) || ray.direction.y >= -EPS) return null;
  let best: { spot: RestSpot; distance: number } | null = null;
  for (const parent of items) {
    if (parent.id === child.id || !parent.position || !isStackSurface(parent)) continue;
    surfaceLevels(parent).forEach((height, level) => {
      const distance = (floorY + height - ray.origin.y) / ray.direction.y;
      if (distance <= 0 || (best && distance >= best.distance)) return;
      const at = { x: ray.origin.x + ray.direction.x * distance, z: ray.origin.z + ray.direction.z * distance };
      if (!restsAt(child, at, parent, level, room)) return;
      best = { spot: { on: parent.id, level, height, at }, distance };
    });
  }
  return (best as { spot: RestSpot } | null)?.spot ?? null;
}

/**
 * A spot as a drag leaves it: on a sill, the child's whole footprint pulled
 * inside the walls; then the drag's own snap (grid, neighbours, walls) when
 * the child still stands on that level after it. Null when it no longer
 * stands there at all: the floor.
 */
export function snapSpot(child: FurnitureItem, spot: RestSpot, items: readonly FurnitureItem[], room: StackRoom, snap?: (x: number, z: number) => Vec2): RestSpot | null {
  const parent = byId(items).get(spot.on);
  if (!parent) return null;
  let at = spot.at;
  if (parent.type === 'window' && room.building) at = clampToFootprint(child, at, room.building.width, room.building.height, room.building.cutout);
  const snapped = snap?.(at.x, at.z);
  if (snapped && restsAt(child, snapped, parent, spot.level, room)) return { ...spot, at: { x: snapped.x, z: snapped.z } };
  return restsAt(child, at, parent, spot.level, room) ? { ...spot, at } : null;
}

/** The child carried from its parent's old place to its new one: the same spot on it, turned with it. */
function carried(child: FurnitureItem, from: FurnitureItem, to: FurnitureItem): FurnitureItem {
  if (!child.position || !from.position || !to.position) return child;
  const offset = local(from, child.position);
  const x = from.mirrored === to.mirrored ? offset.x : -offset.x;
  const turn = (to.rotation ?? 0) - (from.rotation ?? 0);
  const rotation = to.rotation ?? 0;
  const position = {
    x: to.position.x + x * Math.cos(rotation) + offset.z * Math.sin(rotation),
    z: to.position.z - x * Math.sin(rotation) + offset.z * Math.cos(rotation),
  };
  const next: FurnitureItem = { ...child, position };
  if (turn !== 0) next.rotation = ((((child.rotation ?? 0) + turn) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  return next;
}

function moved(a: FurnitureItem, b: FurnitureItem): boolean {
  return a.position?.x !== b.position?.x || a.position?.z !== b.position?.z || (a.rotation ?? 0) !== (b.rotation ?? 0) || a.mirrored !== b.mirrored;
}

/**
 * One storey's items after an edit, with every rest settled (#1115). `before`
 * is the storey's items before it (undefined for a storey the edit made);
 * `room` is the storey's ceiling and the building's walls.
 *
 * - A child whose parent moved, turned or mirrored while the child itself
 *   was left alone rides along: the same spot on the parent. A lock pins a
 *   child to its surface, not to the room, so a locked child rides too.
 * - A child whose parent is gone (removed, sold, cleared) drops to the
 *   floor where it is.
 * - A child that no longer stands where it rests (moved off, the parent
 *   shrank under it, either grew so it no longer has room under the board
 *   above or the ceiling) lands on the level nearest its old height that
 *   it fits, on the surface under it, or on the floor.
 * - A new stackable item placed over a surface rests on it: a catalogue
 *   add, a paste or a duplicate.
 *
 * Returns `after` itself when nothing changes.
 */
export function settleRests(before: readonly FurnitureItem[] | undefined, after: FurnitureItem[], room?: StackRoom): FurnitureItem[] {
  const old = before ? byId(before) : null;
  const now = byId(after);
  let changed = false;
  const next = after.map((item) => {
    if (item.restsOn === undefined) {
      if (item.restLevel !== undefined) {
        changed = true;
        return withRest(item, null);
      }
      if (!old || old.has(item.id) || !item.position || !isStackable(item)) return item;
      const spot = surfaceUnder(item, item.position, after, { room });
      if (!spot) return item;
      changed = true;
      return withRest(item, spot, after);
    }
    const parent = now.get(item.restsOn);
    if (!parent || !parent.position || parent === item || !isStackSurface(parent) || !isStackable(item)) {
      changed = true;
      // A new copy whose surface wasn't copied with it (a set, a room) stands on what is under it.
      const fresh = old && !old.has(item.id) && item.position ? surfaceUnder(item, item.position, after, { room }) : null;
      return withRest(item, fresh, after);
    }
    let child = item;
    const parentBefore = old?.get(parent.id);
    const childBefore = old?.get(item.id);
    if (parentBefore && childBefore && !moved(childBefore, item) && parentBefore !== parent && moved(parentBefore, parent)) child = carried(item, parentBefore, parent);
    if (!child.position) return child;
    const levels = surfaceLevels(parent);
    const level = restLevelIndex(child, levels.length);
    if (!restsAt(child, child.position, parent, level, room)) {
      const was = surfaceLevels(parentBefore ?? parent);
      const spot = surfaceUnder(child, child.position, after, { nearHeight: was[restLevelIndex(child, was.length)], room });
      child = withRest(child, spot, after);
    } else if (child.restLevel !== undefined && level === levels.length - 1) {
      child = withRest(child, { on: parent.id, level }, after);
    }
    if (child !== item) changed = true;
    return child;
  });
  return changed ? next : after;
}

/**
 * A stored storey's rests kept to real ones (schema): a rest on an item that
 * isn't there, isn't a surface, or is the item itself goes, and so does a
 * level without a rest. Positions are left as stored. `items` itself when
 * nothing goes.
 */
export function pruneRests(items: FurnitureItem[]): FurnitureItem[] {
  if (!items.some((item) => item.restsOn !== undefined || item.restLevel !== undefined)) return items;
  let changed = false;
  const next = items.map((item) => {
    const keep = item.restsOn !== undefined && isStackable(item) && restingParent(item, items) !== null;
    const next = keep ? item : withRest(item, null);
    if (next !== item) changed = true;
    return next;
  });
  return changed ? next : items;
}

/**
 * Copies of `sources` (the same order, fresh ids) resting on the copies of
 * their surfaces: a pasted or duplicated table brings its vase with it. A
 * rest on a surface that wasn't copied stays on the original, which the
 * reducer then settles (it may be off it now). `copies` itself when none rests.
 */
export function remapRests<T extends FurnitureItem>(sources: readonly Pick<FurnitureItem, 'id'>[], copies: T[]): T[] {
  if (!copies.some((copy) => copy.restsOn !== undefined)) return copies;
  const fresh = new Map<string, string>();
  sources.forEach((source, index) => {
    const copy = copies[index];
    if (copy) fresh.set(source.id, copy.id);
  });
  return copies.map((copy) => {
    const on = copy.restsOn === undefined ? undefined : fresh.get(copy.restsOn);
    return on === undefined ? copy : { ...copy, restsOn: on };
  });
}

/** The items resting on any of `parentIds`: what a drag of those parents carries. */
export function restingChildren(parentIds: ReadonlySet<string>, items: readonly FurnitureItem[]): FurnitureItem[] {
  return items.filter((item) => item.restsOn !== undefined && parentIds.has(item.restsOn) && !parentIds.has(item.id) && restingParent(item, items) !== null);
}

/** A touch press held still this long keeps the dragged item on the floor. */
export const FLOOR_HOLD_MS = 500;
/** How far (CSS px) a held touch may wander and still be held still: under the touch drag threshold (10 px). */
export const FLOOR_HOLD_SLOP_PX = 6;

/** A press being watched for a hold: where and when it last came to rest, and whether it has been held still long enough. */
export interface PressHold {
  x: number;
  y: number;
  since: number;
  held: boolean;
}

/** A press starting at a point and time (`event.timeStamp`). */
export function pressHold(x: number, y: number, time: number): PressHold {
  return { x, y, since: time, held: false };
}

/**
 * The press after a pointer event at a point and time: held once it has
 * stayed within `FLOOR_HOLD_SLOP_PX` for `FLOOR_HOLD_MS`; a move further
 * before that starts the count again from there. So a slow drag that only
 * takes long to reach the drag threshold is not a hold.
 */
export function trackHold(hold: PressHold, x: number, y: number, time: number): PressHold {
  if (hold.held) return hold;
  if (time - hold.since >= FLOOR_HOLD_MS) return { ...hold, held: true };
  return Math.hypot(x - hold.x, y - hold.y) > FLOOR_HOLD_SLOP_PX ? pressHold(x, y, time) : hold;
}

/** Whether a drag stays on the floor: Alt held, or a touch press held still before it moved (#1115). */
export function keepsToFloor(altKey: boolean, pointerType: string, hold: PressHold): boolean {
  return altKey || (pointerType === 'touch' && hold.held);
}

/** What a drag move knows about stacking (#1115): keep it on the floor, the pointer's ray in the 3D view, and the drag's own snap. */
export interface StackDragHint {
  floorOnly: boolean;
  /** The pointer's ray, moved by the grab offset: where it meets a level is where the item's centre goes. */
  ray?: Ray | undefined;
  /** The grid, neighbour and wall snap the drag applies on the floor, for a spot on a surface too. */
  snap?: ((x: number, z: number) => Vec2) | undefined;
}
