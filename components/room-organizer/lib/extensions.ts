import { MAX_ROOM_DIMENSION } from './constants';
import { planIsDrawing } from './floor-plan-fit';
import { shellWalls, type FootprintBuilding, type FootprintRect, type ShellWall } from './footprint';
import { buildingRects, groundLot, isGroundCover, labelledBlockers, laidGrounds, standOnGround, type GroundRect, type GroundSite, type LaidGround } from './grounds';
import { ROOF_EAVE_OVERHANG } from './roof-shape';
import { hasNeighbourOn } from './site';
import { buildingHeight, floorElevation, storeyHeight } from './storeys';
import { entrancePlanOutline } from './street';
import type { KeepOutRect } from './geometry';
import type { Balcony, FloorLayout, GroundCover, GroundPatch, RoofStyle, RoomLayout, Vec2 } from './types';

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
 * porch hides one rather than moving it. A cover stands only while it
 * clears what hangs over it (a balcony, the eaves): `standingCovers`.
 */

/** What a balcony's rule reads of the house. */
export interface BalconySite extends Omit<GroundSite, 'floors'> {
  floors: readonly Pick<FloorLayout, 'height' | 'balconies' | 'hiddenWalls' | 'floorPlanImage' | 'floorPlanMode'>[];
  roof?: { style: RoofStyle } | undefined;
}

/** What a cover's rule reads: the balconies and eaves over it, the doors it keeps clear of, its surface. */
export interface CoverSite extends Omit<BalconySite, 'floors'> {
  floors: readonly Pick<FloorLayout, 'height' | 'balconies' | 'hiddenWalls' | 'floorPlanImage' | 'floorPlanMode' | 'items'>[];
  grounds?: readonly GroundPatch[] | undefined;
}

function rectsOverlap(a: FootprintRect, b: FootprintRect): boolean {
  const eps = 1e-9;
  return a.x0 < b.x1 - eps && b.x0 < a.x1 - eps && a.z0 < b.z1 - eps && b.z0 < a.z1 - eps;
}

// ---------------------------------------------------------------------------
// Covers: a pergola or a carport over a surface
// ---------------------------------------------------------------------------

/** The smallest surface a pergola or a carport stands over, either way (m). */
export const MIN_COVER_SIZE = 1;
/** Headroom under a cover's beams (m): a walker and a car pass under it. */
export const COVER_CLEARANCE = 2.3;
/** The least headroom a cover lowered under a balcony or the eaves keeps (m); lower, it isn't built. */
export const COVER_MIN_HEADROOM = 2;
/** A post's side (m). */
export const COVER_POST = 0.12;
/** The beams' depth over their underside, and what stands on them: a pergola's rafters, a carport's sheet (m). */
export const COVER_BEAM_DEPTH = 0.18;
export const PERGOLA_RAFTER_DEPTH = 0.12;
export const CARPORT_ROOF_DEPTH = 0.06;
/** A post's outer face stands this far in from its surface's edge (m). */
const POST_INSET = 0.06;
/** The most a beam spans between two posts (m). */
const MAX_POST_SPAN = 3.6;
/** A post this close to an outer wall (centre to face, m) isn't built: the beam is fixed to the wall there. */
const WALL_FIXING_REACH = 0.2;
/** Kept clear in front of an outer door: its width plus this either side, out at least `DOOR_REACH` (m). */
const DOOR_MARGIN = 0.1;
const DOOR_REACH = 0.9;
/** A door this close to a wall's line (m) is in that wall. */
const DOOR_ON_WALL = 0.35;
/** The gap a cover's top keeps under a balcony's slab or the eaves (m). */
const COVER_TOP_GAP = 0.03;

/** Whether a surface is big enough to carry its cover. */
export function coverFits(rect: GroundRect): boolean {
  return rect.w >= MIN_COVER_SIZE - 1e-9 && rect.d >= MIN_COVER_SIZE - 1e-9;
}

/** `count + 1` points from `a` to `b`, `count` the fewest spans no longer than `MAX_POST_SPAN`. */
function postRow(a: number, b: number): number[] {
  const count = Math.max(1, Math.ceil((b - a) / MAX_POST_SPAN - 1e-9));
  return Array.from({ length: count + 1 }, (_, i) => a + ((b - a) * i) / count);
}

/** The line the posts and beams stand on: the surface's edge, `POST_INSET` and half a post in. */
export function coverPostLine(rect: GroundRect): FootprintRect {
  const half = COVER_POST / 2 + POST_INSET;
  return { x0: rect.x + half, x1: rect.x + rect.w - half, z0: rect.z + half, z1: rect.z + rect.d - half };
}

/** Where a cover's posts could stand: round its surface's edge, a beam's span apart at most. */
export function coverPostSpots(rect: GroundRect): Vec2[] {
  const line = coverPostLine(rect);
  const xs = postRow(line.x0, line.x1);
  const zs = postRow(line.z0, line.z1);
  const posts: Vec2[] = [];
  for (const x of xs) posts.push({ x, z: line.z0 }, { x, z: line.z1 });
  for (const z of zs.slice(1, -1)) posts.push({ x: line.x0, z }, { x: line.x1, z });
  return posts;
}

/** Distance from a point to an axis-aligned wall. */
function toWall(point: Vec2, wall: ShellWall): number {
  const x = Math.min(Math.max(point.x, Math.min(wall.x1, wall.x2)), Math.max(wall.x1, wall.x2));
  const z = Math.min(Math.max(point.z, Math.min(wall.z1, wall.z2)), Math.max(wall.z1, wall.z2));
  return Math.hypot(point.x - x, point.z - z);
}

/** What each ground-floor door in an outer wall keeps clear outside: its walk span and its swing, with a margin. */
export function outerDoorClearings(site: CoverSite): FootprintRect[] {
  const items = site.floors[0]?.items ?? [];
  const clearings: FootprintRect[] = [];
  if (!items.some((item) => item.type === 'door')) return clearings;
  const frames = shellWalls(site).map(wallFrame);
  for (const item of items) {
    if (item.type !== 'door' || !item.position) continue;
    const { x, z } = item.position;
    for (const frame of frames) {
      const across = frame.alongX ? z - frame.line : x - frame.line;
      const along = frame.alongX ? x : z;
      if (Math.abs(across) > DOOR_ON_WALL || along < frame.lo - 1e-9 || along > frame.hi + 1e-9) continue;
      const a0 = along - item.width / 2 - DOOR_MARGIN;
      const a1 = along + item.width / 2 + DOOR_MARGIN;
      const far = frame.line + frame.out * (Math.max(item.width, DOOR_REACH) + DOOR_MARGIN);
      const c0 = Math.min(frame.line, far);
      const c1 = Math.max(frame.line, far);
      clearings.push(frame.alongX ? { x0: a0, x1: a1, z0: c0, z1: c1 } : { x0: c0, x1: c1, z0: a0, z1: a1 });
      break;
    }
  }
  return clearings;
}

/**
 * The posts a cover stands on: its spots, less any within `WALL_FIXING_REACH`
 * of an outer wall (the beam is fixed to the wall there) and any in front of
 * an outer door (its walk span or its swing).
 */
export function coverPosts(rect: GroundRect, site: CoverSite): Vec2[] {
  const walls = shellWalls(site);
  const clearings = outerDoorClearings(site);
  const half = COVER_POST / 2;
  return coverPostSpots(rect).filter(
    (post) =>
      !walls.some((wall) => toWall(post, wall) < WALL_FIXING_REACH) &&
      !clearings.some((clear) => rectsOverlap({ x0: post.x - half, x1: post.x + half, z0: post.z - half, z1: post.z + half }, clear))
  );
}

/** How high over its beams' underside a cover's top stands (m). */
export function coverBuildUp(cover: GroundCover): number {
  return COVER_BEAM_DEPTH + (cover === 'carport' ? CARPORT_ROOF_DEPTH : PERGOLA_RAFTER_DEPTH);
}

/**
 * The lowest thing hanging over `rect` (world Y of its underside): a shown
 * balcony's slab or the roof's eaves; Infinity when nothing does.
 */
export function overheadAt(rect: FootprintRect, site: BalconySite): number {
  let ceiling = Infinity;
  for (const shown of allShownBalconies(site)) {
    if (rectsOverlap(rect, shown.rect)) ceiling = Math.min(ceiling, shown.y - BALCONY_TOP_DROP - BALCONY_SLAB);
  }
  if (site.roof && site.roof.style !== 'none') {
    const o = ROOF_EAVE_OVERHANG;
    const eaves = buildingRects(site).map((house) => ({ x0: house.x0 - o, x1: house.x1 + o, z0: house.z0 - o, z1: house.z1 + o }));
    if (eaves.some((band) => rectsOverlap(rect, band))) ceiling = Math.min(ceiling, buildingHeight(site.floors));
  }
  return ceiling;
}

/** A cover as it stands: its surface, its posts on the ground under them and its beams' underside. */
export interface StandingCover {
  id: string;
  cover: GroundCover;
  x: number;
  z: number;
  w: number;
  d: number;
  posts: Array<Vec2 & { y: number }>;
  /** World Y of the beams' underside. */
  topY: number;
}

/** Why a cover isn't built (or can't be), for the panel to say. */
export type CoverMisfit = 'too-small' | 'too-low';

/**
 * How `ground`'s cover stands, or why it can't: the beams `COVER_CLEARANCE`
 * over the highest ground under it, lowered to clear a balcony or the eaves
 * over it, never under `COVER_MIN_HEADROOM`.
 */
export function coverFrame(ground: LaidGround & { cover: GroundCover }, site: CoverSite): StandingCover | CoverMisfit {
  if (!coverFits(ground)) return 'too-small';
  const halfDepth = site.height / 2;
  const foot = (z: number): number => standOnGround(ground, site.terrain, halfDepth, z);
  const highest = Math.max(foot(ground.z), foot(ground.z + ground.d));
  const ceiling = overheadAt({ x0: ground.x, x1: ground.x + ground.w, z0: ground.z, z1: ground.z + ground.d }, site);
  const topY = Math.min(highest + COVER_CLEARANCE, ceiling - COVER_TOP_GAP - coverBuildUp(ground.cover));
  if (topY - highest < COVER_MIN_HEADROOM - 1e-9) return 'too-low';
  const posts = coverPosts(ground, site).map((post) => ({ ...post, y: foot(post.z) }));
  return { id: ground.id, cover: ground.cover, x: ground.x, z: ground.z, w: ground.w, d: ground.d, posts, topY };
}

/** Every drawn surface's cover that stands. */
export function standingCovers(site: CoverSite): StandingCover[] {
  if (!site.grounds?.some((ground) => ground.cover !== undefined)) return [];
  const standing: StandingCover[] = [];
  for (const ground of laidGrounds(site)) {
    if (!isGroundCover(ground.cover)) continue;
    const frame = coverFrame({ ...ground, cover: ground.cover }, site);
    if (typeof frame !== 'string') standing.push(frame);
  }
  return standing;
}

/** Why surface `id`'s cover doesn't stand, or null when it does (or it has none, or isn't drawn). */
export function coverMisfit(site: CoverSite, id: string): CoverMisfit | null {
  const ground = laidGrounds(site).find((entry) => entry.id === id);
  if (!ground || !isGroundCover(ground.cover)) return null;
  const frame = coverFrame({ ...ground, cover: ground.cover }, site);
  return typeof frame === 'string' ? frame : null;
}

/**
 * `layout` with surface `id`'s cover set (#1117), or taken away by null. A
 * cover goes only on a drawn surface where it stands; an unknown id, a
 * refusal or no change returns `layout` itself.
 */
export function withGroundCover(layout: RoomLayout, id: string, cover: GroundCover | null): RoomLayout {
  const grounds = layout.grounds ?? [];
  const current = grounds.find((ground) => ground.id === id);
  if (!current || (current.cover ?? null) === cover) return layout;
  const { cover: _old, ...open } = current;
  if (cover === null) return { ...layout, grounds: grounds.map((ground) => (ground.id === id ? open : ground)) };
  if (!isGroundCover(cover)) return layout;
  const next: RoomLayout = { ...layout, grounds: grounds.map((ground) => (ground.id === id ? { ...open, cover } : ground)) };
  return standingCovers(next).some((standing) => standing.id === id) ? next : layout;
}

/** Each standing cover's posts as keep-out on the ground floor: furniture stands clear of them, as of the porch. */
export function coverPostKeepOut(site: CoverSite): KeepOutRect[] {
  const half = COVER_POST / 2;
  return standingCovers(site).flatMap((cover) =>
    cover.posts.map((post) => ({ x0: post.x - half, x1: post.x + half, z0: post.z - half, z1: post.z + half, post: true }))
  );
}

type CoverEntry = [GroundCover, number, number, number, number, number, number[]];

/** What the lot and the GLB build the covers from, as a value: an effect keyed on it rebuilds only when one changes. */
export function coversSceneKey(site: CoverSite): string {
  const standing = standingCovers(site);
  if (standing.length === 0) return '';
  return JSON.stringify(
    standing.map(({ cover, x, z, w, d, topY, posts }): CoverEntry => [cover, x, z, w, d, topY, posts.flatMap((post) => [post.x, post.z, post.y])])
  );
}

/** The covers a `coversSceneKey` names (ids are not part of the picture). */
export function coversFromSceneKey(key: string): StandingCover[] {
  if (key === '') return [];
  return (JSON.parse(key) as CoverEntry[]).map(([cover, x, z, w, d, topY, flat], index) => {
    const posts: Array<Vec2 & { y: number }> = [];
    for (let i = 0; i + 2 < flat.length; i += 3) posts.push({ x: flat[i]!, z: flat[i + 1]!, y: flat[i + 2]! });
    return { id: `shown-${index}`, cover, x, z, w, d, topY, posts };
  });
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
/** The slab's top stands this far under the storey's floor, which stops at the wall (m). */
export const BALCONY_TOP_DROP = 0.002;
/** A storey lower than this (floor to floor, m) has no door out to a balcony. */
export const BALCONY_MIN_STOREY = 2;
/** Under a pitched roof the eaves hang at the top storey's wall head: it needs this much (m). */
export const BALCONY_MIN_UNDER_EAVES = 2.2;
/** The widths and depths the panel offers (m). */
export const BALCONY_WIDTHS: readonly number[] = [1.2, 1.6, 2, 2.4, 3, 3.6, 4.8, 6];
export const BALCONY_DEPTHS: readonly number[] = [0.8, 1, 1.2, 1.5, 1.8, 2.1, 2.4];
/** A new balcony's size (m). */
export const BALCONY_DEFAULT = { width: 2.4, depth: 1.2 } as const;

/** A wall in the frame a balcony is placed in: along x or z, its span, its line and which way is out. */
export interface BalconyWallFrame {
  wall: ShellWall;
  alongX: boolean;
  lo: number;
  hi: number;
  line: number;
  out: 1 | -1;
}

function wallFrame(wall: ShellWall): BalconyWallFrame {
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

export function balconyWallFrame(site: FootprintBuilding, wallId: Balcony['wall']): BalconyWallFrame | null {
  const wall = shellWalls(site).find((entry) => entry.id === wallId);
  return wall ? wallFrame(wall) : null;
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

/** Why a balcony isn't built (or can't be), for the panel to say. */
export type BalconyMisfit =
  | 'ground-floor'
  | 'too-low'
  | 'traced'
  | 'off-wall'
  | 'hidden-wall'
  | 'into-house'
  | 'party-wall'
  | 'neighbour'
  | 'street'
  | 'porch'
  | 'overlap'
  | 'too-many';

/** Whether storey `floorIndex` is too low for a door out: under `BALCONY_MIN_STOREY`, or a knee wall under a pitched roof. */
function storeyTooLow(site: BalconySite, floorIndex: number): boolean {
  const height = storeyHeight(site.floors[floorIndex]);
  if (height < BALCONY_MIN_STOREY - 1e-9) return true;
  const pitched = site.roof?.style === 'gable' || site.roof?.style === 'hipped';
  return pitched && floorIndex === site.floors.length - 1 && height < BALCONY_MIN_UNDER_EAVES - 1e-9;
}

/**
 * Why `balcony` can't stand on storey `floorIndex` beside `others` (the
 * storey's balconies it must keep clear of), or null when it can. Only
 * from an upper storey (a ground-floor one is a terrace: a garden surface)
 * tall enough for a door out and built in 3D (not its own traced plan), on
 * a shown wall, clear of the L's other wing, of a party wall, of the
 * neighbours' row and the pavement, and of the porch's cut on that storey.
 */
export function balconyMisfit(balcony: Balcony, site: BalconySite, floorIndex: number, others: readonly Balcony[]): BalconyMisfit | null {
  const floor = site.floors[floorIndex];
  if (floorIndex < 1 || !floor) return 'ground-floor';
  if (storeyTooLow(site, floorIndex)) return 'too-low';
  if (planIsDrawing(floor)) return 'traced';
  const rect = balconyRect(balcony, site);
  if (!rect) return 'off-wall';
  if (balcony.wall !== 'notch-x' && balcony.wall !== 'notch-z' && floor.hiddenWalls?.includes(balcony.wall)) return 'hidden-wall';
  if (buildingRects(site).some((house) => rectsOverlap(rect, house))) return 'into-house';
  if ((balcony.wall === 'east' || balcony.wall === 'west') && hasNeighbourOn(site.neighbours, balcony.wall)) return 'party-wall';
  if (labelledBlockers(site).some((blocker) => blocker.reason === 'by-neighbour' && rectsOverlap(rect, blocker.rect))) return 'neighbour';
  const lot = groundLot(site);
  if (rect.x0 < lot.x0 - 1e-9 || rect.x1 > lot.x1 + 1e-9 || rect.z0 < lot.z0 - 1e-9 || rect.z1 > lot.z1 + 1e-9) return 'street';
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

/** Each stored balcony of storey `floorIndex` and why it isn't built (null: it is), in order: one kept loop for the scene and the panel. */
export function balconyStates(site: BalconySite, floorIndex: number): Array<{ balcony: Balcony; misfit: BalconyMisfit | null }> {
  const balconies = site.floors[floorIndex]?.balconies;
  if (!balconies || balconies.length === 0) return [];
  const kept: Balcony[] = [];
  return balconies.map((balcony) => {
    const misfit = balconyMisfit(balcony, site, floorIndex, kept);
    if (misfit === null) kept.push(balcony);
    return { balcony, misfit };
  });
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
  const states = balconyStates(site, floorIndex);
  if (states.length === 0 || floorIndex < 1) return [];
  const y = floorElevation(site.floors, floorIndex);
  return states
    .filter((state) => state.misfit === null)
    .map(({ balcony }) => ({ balcony, rect: balconyRect(balcony, site)!, frame: balconyWallFrame(site, balcony.wall)!, y, floorIndex }));
}

/** Every storey's shown balconies. */
export function allShownBalconies(site: BalconySite): ShownBalcony[] {
  if (!site.floors.some((floor) => floor.balconies && floor.balconies.length > 0)) return [];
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
 * and the reducer's own rule. The candidate must be built where the scene's
 * kept loop would put it (`balconyStates`, with it in its place), and clear
 * of every stored balcony there, hidden ones too: one hidden now can't win
 * the spot later, when a change to the house shows it again.
 */
export function balconyRefusal(layout: RoomLayout, floorIndex: number, candidate: Balcony): BalconyMisfit | null {
  const floor = layout.floors[floorIndex];
  if (!floor || floorIndex < 1) return 'ground-floor';
  const existing = floor.balconies ?? [];
  const known = existing.some((entry) => entry.id === candidate.id);
  if (!known && existing.length >= MAX_BALCONIES) return 'too-many';
  const fitted = fitBalcony(candidate, layout);
  if (!fitted) return 'off-wall';
  const own = balconyMisfit(fitted, layout, floorIndex, existing);
  if (own !== null) return own;
  const list = known ? existing.map((entry) => (entry.id === fitted.id ? fitted : entry)) : [...existing, fitted];
  const floors = layout.floors.map((each, index) => (index === floorIndex ? { ...each, balconies: list } : each));
  const state = balconyStates({ ...layout, floors }, floorIndex).find((entry) => entry.balcony.id === fitted.id);
  return state?.misfit ?? null;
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

/** A storey's keep-out (`floorKeepOut`) with the cover posts on the ground floor: what furniture collides with. */
export function withCoverPosts(keepOut: KeepOutRect[], site: CoverSite, floorIndex: number): KeepOutRect[] {
  if (floorIndex !== 0) return keepOut;
  const posts = coverPostKeepOut(site);
  return posts.length === 0 ? keepOut : [...keepOut, ...posts];
}
