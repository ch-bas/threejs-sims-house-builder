import { MAX_ROOM_DIMENSION } from './constants';
import { shellWalls, type FootprintBuilding, type FootprintRect, type ShellWall } from './footprint';
import { MIN_COVER_SIZE, buildingRects, standOnGround, type GroundRect, type LaidGround } from './grounds';
import { hasNeighbourOn } from './site';
import { floorElevation } from './storeys';
import { entrancePlanOutline } from './street';
import type { Balcony, EntranceSpec, FootprintCutout, FloorLayout, NeighbourSpec, RoomLayout, TerrainSpec, Vec2 } from './types';

/**
 * Exterior extensions (#1117): a pergola or a carport over a garden surface,
 * and balconies on an upper storey's outer walls. Pure: where the posts
 * stand, where a balcony lies and whether it may, the reducer's edits and
 * the schema's repair. The scene and the GLB (three/extensions.ts), the plan
 * (canvas-2d/extensions-plan.ts), the SVG and DXF
 * (lib/plan-export/extensions-export.ts) and the walk all read these.
 *
 * A cover lives on its surface (`GroundPatch.cover`), so the surface's rule
 * (the lot, the house, the porch steps, the party walls) is its rule, and it
 * goes where the surface goes. A balcony is drawn only while it fits the
 * house as it stands (`shownBalconies`), as a surface is: a resize or a new
 * porch hides one rather than moving it.
 */

// ---------------------------------------------------------------------------
// Covers: a pergola or a carport over a surface
// ---------------------------------------------------------------------------

/** Headroom under a cover's beams (m): a walker and a car pass under it. */
export const COVER_CLEARANCE = 2.3;
/** A post's side (m). */
export const COVER_POST = 0.12;
/** A post's outer face stands this far in from its surface's edge (m). */
const POST_INSET = 0.06;
/** The most a beam spans between two posts (m). */
const MAX_POST_SPAN = 3.6;

/** Whether a surface is big enough to carry its cover. */
export function coverFits(rect: GroundRect): boolean {
  return rect.w >= MIN_COVER_SIZE - 1e-9 && rect.d >= MIN_COVER_SIZE - 1e-9;
}

/** `count + 1` points from `a` to `b`, `count` the fewest spans no longer than `MAX_POST_SPAN`. */
function postRow(a: number, b: number): number[] {
  const count = Math.max(1, Math.ceil((b - a) / MAX_POST_SPAN - 1e-9));
  return Array.from({ length: count + 1 }, (_, i) => a + ((b - a) * i) / count);
}

/** Where a cover's posts stand: round its surface's edge, a beam's span apart at most. */
export function coverPosts(rect: GroundRect): Vec2[] {
  const half = COVER_POST / 2 + POST_INSET;
  const xs = postRow(rect.x + half, rect.x + rect.w - half);
  const zs = postRow(rect.z + half, rect.z + rect.d - half);
  const z0 = zs[0]!;
  const z1 = zs[zs.length - 1]!;
  const x0 = xs[0]!;
  const x1 = xs[xs.length - 1]!;
  const posts: Vec2[] = [];
  for (const x of xs) posts.push({ x, z: z0 }, { x, z: z1 });
  for (const z of zs.slice(1, -1)) posts.push({ x: x0, z }, { x: x1, z });
  return posts;
}

/** The surfaces with a cover that stands: drawn, covered and big enough. */
export function coveredGrounds<G extends GroundRect & { cover?: LaidGround['cover'] }>(grounds: readonly G[]): G[] {
  return grounds.filter((ground) => ground.cover !== undefined && coverFits(ground));
}

/**
 * Where a cover's posts stand and how high its top is: each post on the
 * surface under it (its slope or its level), the beams level at
 * `COVER_CLEARANCE` over the highest foot.
 */
export function coverFrame(ground: LaidGround, terrain: TerrainSpec | undefined, halfDepth: number): { posts: Array<Vec2 & { y: number }>; topY: number } {
  const posts = coverPosts(ground).map((post) => ({ ...post, y: standOnGround(ground, terrain, halfDepth, post.z) }));
  const topY = Math.max(...posts.map((post) => post.y)) + COVER_CLEARANCE;
  return { posts, topY };
}

// ---------------------------------------------------------------------------
// Balconies
// ---------------------------------------------------------------------------

export const MAX_BALCONIES = 8;
export const BALCONY_MIN_WIDTH = 0.8;
export const BALCONY_MAX_WIDTH = 12;
export const BALCONY_MIN_DEPTH = 0.6;
export const BALCONY_MAX_DEPTH = 2.4;
/** The railing's top over the balcony's floor (m). */
export const BALCONY_RAIL_HEIGHT = 1;
/** The slab's thickness under the balcony's floor (m). */
export const BALCONY_SLAB = 0.15;
/** The widths and depths the panel offers (m). */
export const BALCONY_WIDTHS: readonly number[] = [1.2, 1.6, 2, 2.4, 3, 3.6, 4.8, 6];
export const BALCONY_DEPTHS: readonly number[] = [0.8, 1, 1.2, 1.5, 1.8, 2.1, 2.4];
/** A new balcony's size (m). */
export const BALCONY_DEFAULT = { width: 2.4, depth: 1.2 } as const;

/** What a balcony's rule reads of the house. */
export interface BalconySite extends Omit<FootprintBuilding, 'cutout'> {
  cutout?: FootprintCutout | undefined;
  neighbours?: NeighbourSpec | undefined;
  entrance?: EntranceSpec | undefined;
  terrain?: TerrainSpec | undefined;
  floors: readonly Pick<FloorLayout, 'height' | 'balconies'>[];
}

/** A wall in the frame a balcony is placed in: along x or z, its span, its line and which way is out. */
export interface BalconyWallFrame {
  wall: ShellWall;
  alongX: boolean;
  lo: number;
  hi: number;
  line: number;
  out: 1 | -1;
}

export function balconyWallFrame(site: FootprintBuilding, wallId: Balcony['wall']): BalconyWallFrame | null {
  const wall = shellWalls(site).find((entry) => entry.id === wallId);
  if (!wall) return null;
  const alongX = wall.z1 === wall.z2;
  const a = alongX ? wall.x1 : wall.z1;
  const b = alongX ? wall.x2 : wall.z2;
  return {
    wall,
    alongX,
    lo: Math.min(a, b),
    hi: Math.max(a, b),
    line: alongX ? wall.z1 : wall.x1,
    out: wall.side === 'north' || wall.side === 'west' ? -1 : 1,
  };
}

/** The balcony's floor in plan (world metres), or null when it isn't on its wall. */
export function balconyRect(balcony: Balcony, site: FootprintBuilding): FootprintRect | null {
  const frame = balconyWallFrame(site, balcony.wall);
  if (!frame) return null;
  const a0 = balcony.at - balcony.width / 2;
  const a1 = balcony.at + balcony.width / 2;
  if (a0 < frame.lo - 1e-9 || a1 > frame.hi + 1e-9) return null;
  const far = frame.line + frame.out * balcony.depth;
  const c0 = Math.min(frame.line, far);
  const c1 = Math.max(frame.line, far);
  return frame.alongX ? { x0: a0, x1: a1, z0: c0, z1: c1 } : { x0: c0, x1: c1, z0: a0, z1: a1 };
}

function rectsOverlap(a: FootprintRect, b: FootprintRect): boolean {
  const eps = 1e-9;
  return a.x0 < b.x1 - eps && b.x0 < a.x1 - eps && a.z0 < b.z1 - eps && b.z0 < a.z1 - eps;
}

/** Why a balcony isn't built (or can't be), for the panel to say. */
export type BalconyMisfit = 'ground-floor' | 'off-wall' | 'into-house' | 'party-wall' | 'porch' | 'overlap' | 'too-many';

/**
 * Why `balcony` can't stand on storey `floorIndex` beside `others` (the
 * storey's other balconies), or null when it can. Only from an upper storey
 * (a ground-floor one is a terrace: a garden surface), on its wall, clear of
 * the L's other wing, of a party wall and of the porch's cut on that storey.
 */
export function balconyMisfit(balcony: Balcony, site: BalconySite, floorIndex: number, others: readonly Balcony[]): BalconyMisfit | null {
  if (floorIndex < 1 || floorIndex >= site.floors.length) return 'ground-floor';
  const rect = balconyRect(balcony, site);
  if (!rect) return 'off-wall';
  if (buildingRects(site).some((house) => rectsOverlap(rect, house))) return 'into-house';
  if ((balcony.wall === 'east' || balcony.wall === 'west') && hasNeighbourOn(site.neighbours, balcony.wall)) return 'party-wall';
  if (balcony.wall === 'north') {
    const porch = entrancePlanOutline(site, floorIndex);
    if (porch && rect.x0 < porch.x1 - 1e-9 && porch.x0 < rect.x1 - 1e-9) return 'porch';
  }
  for (const other of others) {
    if (other.id === balcony.id) continue;
    const otherRect = balconyRect(other, site);
    if (otherRect && rectsOverlap(rect, otherRect)) return 'overlap';
  }
  return null;
}

export interface ShownBalcony {
  balcony: Balcony;
  rect: FootprintRect;
  frame: BalconyWallFrame;
  /** World Y of its floor: the storey's. */
  y: number;
  floorIndex: number;
}

/** The balconies storey `floorIndex` builds: those that fit, each clear of the ones before it. */
export function shownBalconies(site: BalconySite, floorIndex: number): ShownBalcony[] {
  const balconies = site.floors[floorIndex]?.balconies;
  if (!balconies || balconies.length === 0 || floorIndex < 1) return [];
  const shown: ShownBalcony[] = [];
  const kept: Balcony[] = [];
  for (const balcony of balconies) {
    if (balconyMisfit(balcony, site, floorIndex, kept) !== null) continue;
    kept.push(balcony);
    shown.push({
      balcony,
      rect: balconyRect(balcony, site)!,
      frame: balconyWallFrame(site, balcony.wall)!,
      y: floorElevation(site.floors, floorIndex),
      floorIndex,
    });
  }
  return shown;
}

/** Every storey's shown balconies. */
export function allShownBalconies(site: BalconySite): ShownBalcony[] {
  return site.floors.flatMap((_floor, index) => shownBalconies(site, index));
}

/** One straight run of a railing, in world XZ. */
export interface RailRun {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
}

/** A balcony's railing: its outer edge and both ends, the wall side open. */
export function balconyRails(rect: FootprintRect, frame: BalconyWallFrame): RailRun[] {
  const { x0, x1, z0, z1 } = rect;
  if (frame.alongX) {
    const farZ = frame.out < 0 ? z0 : z1;
    const wallZ = frame.out < 0 ? z1 : z0;
    return [
      { x1: x0, z1: farZ, x2: x1, z2: farZ },
      { x1: x0, z1: wallZ, x2: x0, z2: farZ },
      { x1: x1, z1: wallZ, x2: x1, z2: farZ },
    ];
  }
  const farX = frame.out < 0 ? x0 : x1;
  const wallX = frame.out < 0 ? x1 : x0;
  return [
    { x1: farX, z1: z0, x2: farX, z2: z1 },
    { x1: wallX, z1: z0, x2: farX, z2: z0 },
    { x1: wallX, z1: z1, x2: farX, z2: z1 },
  ];
}

/** The walls a balcony may go on: the house's outer walls, less a party wall. */
export function balconyWalls(site: BalconySite): ShellWall[] {
  return shellWalls(site).filter((wall) => !((wall.id === 'east' || wall.id === 'west') && hasNeighbourOn(site.neighbours, wall.id)));
}

/**
 * `balcony` sized and slid onto its wall: width and depth into range (the
 * width no longer than the wall), the centre so it stays on the wall. Null
 * when the wall isn't there or is shorter than the narrowest balcony.
 */
export function fitBalcony(balcony: Balcony, site: FootprintBuilding): Balcony | null {
  const frame = balconyWallFrame(site, balcony.wall);
  if (!frame || ![balcony.at, balcony.width, balcony.depth].every(Number.isFinite)) return null;
  const length = frame.hi - frame.lo;
  if (length < BALCONY_MIN_WIDTH) return null;
  const width = Math.min(length, BALCONY_MAX_WIDTH, Math.max(BALCONY_MIN_WIDTH, balcony.width));
  const depth = Math.min(BALCONY_MAX_DEPTH, Math.max(BALCONY_MIN_DEPTH, balcony.depth));
  const at = Math.min(frame.hi - width / 2, Math.max(frame.lo + width / 2, balcony.at));
  return { id: balcony.id, wall: balcony.wall, at: round(at), width: round(width), depth: round(depth) };
}

function round(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

/** What an edit may change. */
export type BalconyPatch = Partial<Omit<Balcony, 'id'>>;

/**
 * Why storey `floorIndex` of `layout` can't take `candidate` (fitted onto
 * its wall first), or null when it can: what the panel says before it asks,
 * and the reducer's own rule.
 */
export function balconyRefusal(layout: RoomLayout, floorIndex: number, candidate: Balcony): BalconyMisfit | null {
  const floor = layout.floors[floorIndex];
  if (!floor || floorIndex < 1) return 'ground-floor';
  const existing = floor.balconies ?? [];
  if (!existing.some((entry) => entry.id === candidate.id) && existing.length >= MAX_BALCONIES) return 'too-many';
  const fitted = fitBalcony(candidate, layout);
  if (!fitted) return 'off-wall';
  return balconyMisfit(fitted, layout, floorIndex, shownBalconies(layout, floorIndex).map((entry) => entry.balcony));
}

function withBalconies(layout: RoomLayout, floorIndex: number, balconies: Balcony[]): RoomLayout {
  const floors = layout.floors.map((floor, index) => {
    if (index !== floorIndex) return floor;
    if (balconies.length > 0) return { ...floor, balconies };
    const { balconies: _none, ...rest } = floor;
    return rest;
  });
  return { ...layout, floors };
}

/** `layout` with `balcony` on storey `floorIndex`, fitted to its wall, or `layout` itself when it can't stand there. */
export function withBalconyAdded(layout: RoomLayout, floorIndex: number, balcony: Balcony): RoomLayout {
  const floor = layout.floors[floorIndex];
  if (!floor || typeof balcony.id !== 'string' || balcony.id === '' || floor.balconies?.some((entry) => entry.id === balcony.id)) return layout;
  if (balconyRefusal(layout, floorIndex, balcony) !== null) return layout;
  const fitted = fitBalcony(balcony, layout)!;
  return withBalconies(layout, floorIndex, [...(floor.balconies ?? []), fitted]);
}

/** `layout` with balcony `id` on storey `floorIndex` changed and re-fitted, or `layout` itself when refused or unchanged. */
export function withBalconyUpdated(layout: RoomLayout, floorIndex: number, id: string, patch: BalconyPatch): RoomLayout {
  const floor = layout.floors[floorIndex];
  const current = floor?.balconies?.find((entry) => entry.id === id);
  if (!floor?.balconies || !current) return layout;
  const merged: Balcony = { ...current, ...patch, id };
  if (balconyRefusal(layout, floorIndex, merged) !== null) return layout;
  const fitted = fitBalcony(merged, layout)!;
  if (fitted.wall === current.wall && fitted.at === current.at && fitted.width === current.width && fitted.depth === current.depth) return layout;
  return withBalconies(layout, floorIndex, floor.balconies.map((entry) => (entry.id === id ? fitted : entry)));
}

export function withBalconyRemoved(layout: RoomLayout, floorIndex: number, id: string): RoomLayout {
  const floor = layout.floors[floorIndex];
  if (!floor?.balconies?.some((entry) => entry.id === id)) return layout;
  return withBalconies(layout, floorIndex, floor.balconies.filter((entry) => entry.id !== id));
}

const BALCONY_WALLS: ReadonlySet<string> = new Set(['north', 'south', 'east', 'west', 'notch-x', 'notch-z']);
const BALCONY_KEYS: readonly string[] = ['id', 'wall', 'at', 'width', 'depth'] satisfies readonly (keyof Balcony)[];
const MAX_BALCONY_ID_LENGTH = 128;

function isBalcony(value: unknown): value is Balcony {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
  return (
    typeof v.id === 'string' &&
    v.id.length > 0 &&
    v.id.length <= MAX_BALCONY_ID_LENGTH &&
    typeof v.wall === 'string' &&
    BALCONY_WALLS.has(v.wall) &&
    finite(v.at) &&
    Math.abs(v.at) <= MAX_ROOM_DIMENSION &&
    finite(v.width) &&
    v.width > 0 &&
    v.width <= MAX_ROOM_DIMENSION &&
    finite(v.depth) &&
    v.depth > 0 &&
    v.depth <= BALCONY_MAX_DEPTH
  );
}

/**
 * The schema's repair: a stored list is never refused, it keeps the
 * well-formed balconies with only their own keys, the first of each id, up
 * to `MAX_BALCONIES`. Where each lies is not re-fitted: a save loads as
 * stored. The same array when nothing needed repair, undefined when nothing
 * is left.
 */
export function repairBalconies(value: unknown): Balcony[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set<string>();
  let changed = false;
  const kept: Balcony[] = [];
  for (const entry of value as unknown[]) {
    if (kept.length >= MAX_BALCONIES || !isBalcony(entry) || seen.has(entry.id)) {
      changed = true;
      continue;
    }
    seen.add(entry.id);
    if (Object.keys(entry).every((key) => BALCONY_KEYS.includes(key))) {
      kept.push(entry);
    } else {
      changed = true;
      kept.push({ id: entry.id, wall: entry.wall, at: entry.at, width: entry.width, depth: entry.depth });
    }
  }
  if (kept.length === 0) return undefined;
  return changed ? kept : (value as Balcony[]);
}

/** What the scene and the GLB build the balconies from, as a value: an effect keyed on it rebuilds only when one changes. */
export function balconiesSceneKey(site: BalconySite): string {
  const shown = allShownBalconies(site);
  if (shown.length === 0) return '';
  return JSON.stringify(shown.map(({ balcony, y, floorIndex }) => [floorIndex, balcony.wall, balcony.at, balcony.width, balcony.depth, y]));
}
