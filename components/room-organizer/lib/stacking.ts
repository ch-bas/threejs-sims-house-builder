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

import { windowSillHeight } from './street';
import type { FurnitureItem, Vec2 } from './types';

/** Small decor that may stand on a surface. */
const STACKABLE_TYPES: ReadonlySet<string> = new Set([
  'computer', 'lamp', 'plant', 'books', 'candles', 'flowerpot', 'wifi', 'router', 'vase', 'cactus',
]);

type LevelItem = Pick<FurnitureItem, 'type' | 'height'> & Partial<Pick<FurnitureItem, 'sillHeight'>>;
/** A surface's levels above its floor, bottom to top, and the board over each one but the top. */
interface Levels {
  heights: readonly number[];
  board: number;
}
type LevelsOf = (item: LevelItem) => Levels;

const top: LevelsOf = (item) => ({ heights: [item.height], board: 0 });

/** builders-storage.ts: four boards a quarter of the height apart, each 0.05 h thick; the sides' top. */
const bookshelf: LevelsOf = ({ height: h }) => ({ heights: [0, 1, 2, 3].map((i) => (h / 4) * i + h * 0.05).concat(h), board: h * 0.05 });
/** builders-bedroom-ii.ts: four boards on the leaning rails, 2.2 cm thick; no top. */
const ladderShelf: LevelsOf = ({ height: h }) => ({ heights: [0.28, 0.66, 1.04, 1.42].map((f) => (f / 1.8) * h + 0.011), board: 0.022 });
/** builders-bedroom-ii.ts: cubes about 37 cm tall between 1.5 cm boards in a 3.5 cm frame. */
const cubeShelving: LevelsOf = ({ height: h }) => {
  const levels = Math.max(1, Math.round(h / 0.37));
  const cell = (h - 0.035 * 2 - 0.015 * (levels - 1)) / levels;
  const heights = Array.from({ length: levels }, (_, r) => 0.035 + r * (cell + 0.015));
  return { heights: [...heights, h], board: 0.015 };
};
/** builders-bedroom-ii.ts: the vanity's top board, under its mirror. */
const vanity: LevelsOf = ({ height: h }) => ({ heights: [Math.min(0.77, h * 0.53)], board: 0 });
/** The sill of the window's hole: the opening above it is the room to stand in. */
const sill: LevelsOf = (item) => ({ heights: [windowSillHeight(item)], board: 0 });

const SURFACE_LEVELS: Readonly<Record<string, LevelsOf>> = {
  // Tables and desks: the top board is the item's top.
  desk: top, 'dining-table': top, table: top, 'side-table': top, 'coffee-table': top,
  'round-dining-table': top, 'bistro-table': top, 'console-table': top, 'farmhouse-table': top,
  'glass-coffee-table': top, 'bar-table': top,
  // Worktops and cabinets.
  counter: top, 'kitchen-island': top, 'corner-counter': top, nightstand: top, dresser: top,
  'chest-of-drawers': top, sideboard: top, 'shoe-cabinet': top, cabinet: top, 'filing-cabinet': top,
  'blanket-box': top, 'toy-box': top, 'wine-rack': top,
  // builders-hearth.ts: the mantel shelf is the item's top.
  fireplace: top,
  'vanity-table': vanity,
  bookshelf,
  'ladder-shelf': ladderShelf,
  'cube-shelving': cubeShelving,
  window: sill,
};

/** How far into the room (or out) from a window's centre line its sill holds something. */
export const SILL_REACH = 0.3;
const EPS = 1e-6;

function levelsOf(item: LevelItem): Levels | null {
  return Object.hasOwn(SURFACE_LEVELS, item.type) ? SURFACE_LEVELS[item.type]!(item) : null;
}

/** Whether the item is small decor that may stand on a surface. */
export function isStackable(item: Pick<FurnitureItem, 'type'>): boolean {
  return STACKABLE_TYPES.has(item.type);
}

/** Whether things may stand on the item (a surface type, not itself resting on something). */
export function isStackSurface(item: Pick<FurnitureItem, 'type'> & Partial<Pick<FurnitureItem, 'restsOn'>>): boolean {
  return item.restsOn === undefined && Object.hasOwn(SURFACE_LEVELS, item.type);
}

/** The heights things stand at on the item, above its floor, bottom to top; empty for anything else. */
export function surfaceLevels(item: LevelItem): readonly number[] {
  return levelsOf(item)?.heights ?? [];
}

/** The level a child stands on: its `restLevel` while that is a level below the top, else the top. */
export function restLevelIndex(child: Pick<FurnitureItem, 'restLevel'>, levelCount: number): number {
  const level = child.restLevel;
  return level !== undefined && Number.isInteger(level) && level >= 0 && level < levelCount - 1 ? level : levelCount - 1;
}

/** Whether `child` is short enough for the level: up to the board above it; the top has no ceiling. */
function fitsLevel(child: Pick<FurnitureItem, 'height'>, levels: Levels, index: number): boolean {
  const above = levels.heights[index + 1];
  if (above === undefined) return true;
  return child.height <= above - levels.board - levels.heights[index]! + EPS;
}

/** `at` in the parent's own frame (Three's RY convention, as the meshes turn). */
function local(parent: FurnitureItem, at: Vec2): Vec2 {
  const position = parent.position ?? { x: 0, z: 0 };
  const rotation = parent.rotation ?? 0;
  const dx = at.x - position.x;
  const dz = at.z - position.z;
  return { x: dx * Math.cos(rotation) - dz * Math.sin(rotation), z: dx * Math.sin(rotation) + dz * Math.cos(rotation) };
}

/**
 * Whether a child centred at `at` stands on the parent's top: its centre over
 * the parent (a window: along the frame and within `SILL_REACH` of its wall,
 * either side) and its footprint no bigger than the parent's.
 */
export function standsOn(child: Pick<FurnitureItem, 'width' | 'depth'>, at: Vec2, parent: FurnitureItem): boolean {
  if (!parent.position || !isStackSurface(parent)) return false;
  const p = local(parent, at);
  if (parent.type === 'window') {
    return Math.abs(p.x) <= parent.width / 2 + EPS && Math.abs(p.z) <= parent.depth / 2 + SILL_REACH && Math.min(child.width, child.depth) <= parent.width + EPS;
  }
  if (Math.abs(p.x) > parent.width / 2 + EPS || Math.abs(p.z) > parent.depth / 2 + EPS) return false;
  const big = Math.max(child.width, child.depth);
  const small = Math.min(child.width, child.depth);
  return big <= Math.max(parent.width, parent.depth) + EPS && small <= Math.min(parent.width, parent.depth) + EPS;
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
}

/**
 * The surface under a child centred at `at`, top-down as the plan sees it:
 * of the surfaces it stands on, the highest. On one with shelves, the kept
 * level, else the level nearest `nearHeight`, else the top; always one the
 * child fits under. Null for the floor.
 */
export function surfaceUnder(child: FurnitureItem, at: Vec2, items: readonly FurnitureItem[], search: SurfaceSearch = {}): RestSpot | null {
  if (!isStackable(child)) return null;
  let best: RestSpot | null = null;
  for (const parent of items) {
    if (parent.id === child.id || !standsOn(child, at, parent)) continue;
    const levels = levelsOf(parent)!;
    const fits = levels.heights.map((_, index) => index).filter((index) => fitsLevel(child, levels, index));
    if (fits.length === 0) continue;
    let level = fits[fits.length - 1]!;
    if (search.keep?.on === parent.id && fits.includes(search.keep.level)) level = search.keep.level;
    else if (search.nearHeight !== undefined) {
      const near = search.nearHeight;
      level = fits.reduce((a, b) => (Math.abs(levels.heights[b]! - near) < Math.abs(levels.heights[a]! - near) ? b : a));
    }
    const height = levels.heights[level]!;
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
 * nearest hit over its parent that the child fits on wins. So pointing at
 * the third shelf of a bookshelf picks that shelf. `floorY` is the storey's
 * floor in world space. Null when the ray meets none: the floor.
 */
export function surfaceAlongRay(child: FurnitureItem, ray: Ray, floorY: number, items: readonly FurnitureItem[]): RestSpot | null {
  if (!isStackable(child) || ray.direction.y >= -EPS) return null;
  let best: { spot: RestSpot; distance: number } | null = null;
  for (const parent of items) {
    if (parent.id === child.id || !parent.position || !isStackSurface(parent)) continue;
    const levels = levelsOf(parent)!;
    levels.heights.forEach((height, level) => {
      if (!fitsLevel(child, levels, level)) return;
      const distance = (floorY + height - ray.origin.y) / ray.direction.y;
      if (distance <= 0 || (best && distance >= best.distance)) return;
      const at = { x: ray.origin.x + ray.direction.x * distance, z: ray.origin.z + ray.direction.z * distance };
      if (!standsOn(child, at, parent)) return;
      best = { spot: { on: parent.id, level, height, at }, distance };
    });
  }
  return (best as { spot: RestSpot } | null)?.spot ?? null;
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
 * is the storey's items before it (undefined for a storey the edit made).
 *
 * - A child whose parent moved, turned or mirrored while the child itself
 *   was left alone rides along: the same spot on the parent. A lock pins a
 *   child to its surface, not to the room, so a locked child rides too.
 * - A child whose parent is gone (removed, sold, cleared) drops to the
 *   floor where it is.
 * - A child that is no longer over its parent (moved off, or the parent
 *   shrank under it) lands on the surface under it, or on the floor.
 * - A new stackable item placed over a surface rests on it: a catalogue
 *   add, a paste or a duplicate.
 *
 * Returns `after` itself when nothing changes.
 */
export function settleRests(before: readonly FurnitureItem[] | undefined, after: FurnitureItem[]): FurnitureItem[] {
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
      const spot = surfaceUnder(item, item.position, after);
      if (!spot) return item;
      changed = true;
      return withRest(item, spot, after);
    }
    const parent = now.get(item.restsOn);
    if (!parent || !parent.position || parent === item || !isStackSurface(parent) || !isStackable(item)) {
      changed = true;
      // A new copy whose surface wasn't copied with it (a set, a room) stands on what is under it.
      const fresh = old && !old.has(item.id) && item.position ? surfaceUnder(item, item.position, after) : null;
      return withRest(item, fresh, after);
    }
    let child = item;
    const parentBefore = old?.get(parent.id);
    if (parentBefore && old?.get(item.id) === item && parentBefore !== parent && moved(parentBefore, parent)) child = carried(item, parentBefore, parent);
    if (!child.position) return child;
    if (!standsOn(child, child.position, parent)) {
      const levels = surfaceLevels(parentBefore ?? parent);
      const spot = surfaceUnder(child, child.position, after, { nearHeight: levels[restLevelIndex(child, levels.length)] });
      child = withRest(child, spot, after);
    } else {
      const levels = surfaceLevels(parent);
      const level = restLevelIndex(child, levels.length);
      if (child.restLevel !== undefined && level === levels.length - 1) child = withRest(child, { on: parent.id, level }, after);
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

/** A touch press held this long before it moves keeps the dragged item on the floor. */
export const FLOOR_HOLD_MS = 500;

/** Whether a drag stays on the floor: Alt held, or a touch press held still before it moved (#1115). */
export function keepsToFloor(altKey: boolean, pointerType: string, heldMs: number): boolean {
  return altKey || (pointerType === 'touch' && heldMs >= FLOOR_HOLD_MS);
}

/** What a drag move knows about stacking (#1115): keep it on the floor, and the pointer's ray in the 3D view. */
export interface StackDragHint {
  floorOnly: boolean;
  ray?: Ray | undefined;
}
