import { WINDOW_SILL_HEIGHT } from './constants';
import { toCentimetre } from './dormers';
import { cutoutRect } from './footprint';
import { t } from './i18n';
import { INTERIOR_WALL_THICKNESS } from './opening-snap';
import { groundHeightAt } from './site';
import { floorElevation, storeyHeight } from './storeys';
import type { KeepOutRect } from './geometry';
import type { EntranceSpec, FloorLayout, FootprintCutout, FurnitureItem, RoomLayout, TerrainSpec } from './types';

/**
 * The street face of the house (#204): per-window sill heights, a recessed
 * entrance porch, and pavement frontage. Pure, so the builders and the
 * reducer share one set of numbers.
 */

// ---------------------------------------------------------------------------
// Window sills
// ---------------------------------------------------------------------------

export const MIN_SILL_HEIGHT = 0;
export const MAX_SILL_HEIGHT = 2.5;

/**
 * A window's sill height above its floor: its own `sillHeight`, else the
 * shared datum (#212). The wall cuts and the window mesh all read this, so
 * hole and frame stay flush whatever the sill.
 */
export function windowSillHeight(item: Pick<FurnitureItem, 'sillHeight'>): number {
  return item.sillHeight ?? WINDOW_SILL_HEIGHT;
}

export function isSillHeight(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= MIN_SILL_HEIGHT && value <= MAX_SILL_HEIGHT;
}

// ---------------------------------------------------------------------------
// Recessed entrance
// ---------------------------------------------------------------------------

export const ENTRANCE_LIMITS = {
  width: [0.9, 4],
  depth: [0.3, 3],
  height: [2, 4],
  offset: [-50, 50],
} as const;
export const DEFAULT_ENTRANCE: EntranceSpec = { width: 1.4, depth: 1.2 };
const DEFAULT_ENTRANCE_HEIGHT = 2.4;
/** The recess keeps this much front wall either side, and this much house behind it. */
const MIN_PIER = 0.3;
const MIN_HOUSE_BEHIND = 1;
/** A porch lower than this isn't a doorway. */
const MIN_PORCH_HEIGHT = 1.8;
const STEP_RISE = 0.18;
const STEP_GOING = 0.28;
/**
 * A storey floor this close to the street hosts the porch even when it is
 * a little below it — a kerb or threshold step down — rather than sending
 * the entrance a whole storey up the steps (#274).
 */
export const STREET_TOLERANCE = 0.25;

/** The interior wall across the back of the recess, and the door on it. */
export const ENTRANCE_WALL_ID = 'entrance-back';
export const ENTRANCE_DOOR_ID = 'entrance-door';

export function isEntranceSpec(value: unknown): value is EntranceSpec {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  const within = (key: keyof typeof ENTRANCE_LIMITS, optional: boolean) => {
    const n = v[key];
    if (n === undefined) return optional;
    const [min, max] = ENTRANCE_LIMITS[key];
    return typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max;
  };
  if (v.door !== undefined && v.door !== false) return false;
  return within('width', false) && within('depth', false) && within('height', true) && within('offset', true);
}

export function clampEntrance(entrance: EntranceSpec): EntranceSpec {
  const clamp = (key: keyof typeof ENTRANCE_LIMITS, value: number, fallback: number) => {
    const [min, max] = ENTRANCE_LIMITS[key];
    return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
  };
  const next: EntranceSpec = {
    width: clamp('width', entrance.width, DEFAULT_ENTRANCE.width),
    depth: clamp('depth', entrance.depth, DEFAULT_ENTRANCE.depth),
  };
  if (entrance.offset !== undefined) next.offset = clamp('offset', entrance.offset, 0);
  if (entrance.height !== undefined) next.height = clamp('height', entrance.height, DEFAULT_ENTRANCE_HEIGHT);
  if (entrance.door === false) next.door = false;
  return next;
}

/**
 * The spec with its height brought under the street storey's (#275), within
 * the range `isEntranceSpec` accepts: the reducer on every edit, the schema on
 * every load (#587). That range stops at 2 m, so over a lower storey the spec
 * can read more than is built: the geometry stops at the ceiling regardless,
 * and under MIN_PORCH_HEIGHT no porch is built. Returns the spec itself when
 * there is nothing to change.
 */
export function entranceWithinStorey(
  entrance: EntranceSpec,
  building: Pick<EntranceBuilding, 'height' | 'floors' | 'terrain'>
): EntranceSpec {
  if (entrance.height === undefined) return entrance;
  const streetIndex = entranceFloorIndex(building.floors, streetLevel(building.terrain, building.height));
  if (streetIndex === null) return entrance;
  const height = Math.max(ENTRANCE_LIMITS.height[0], Math.min(entrance.height, storeyHeight(building.floors[streetIndex])));
  return height === entrance.height ? entrance : { ...entrance, height };
}

/** Field-by-field equality, so a re-typed value can keep state identity (#279). */
export function sameEntrance(a: EntranceSpec, b: EntranceSpec): boolean {
  return a.width === b.width && a.depth === b.depth && a.offset === b.offset && a.height === b.height && a.door === b.door;
}

/** Street level at the front wall: the terrain's front height, else 0. */
export function streetLevel(terrain: TerrainSpec | undefined, roomDepth: number): number {
  return groundHeightAt(terrain, -roomDepth / 2, roomDepth / 2);
}

/**
 * The storey the entrance opens onto: the one whose floor is within
 * STREET_TOLERANCE of the street, else the lowest whose floor is above it
 * (on a hill the porch skips a basement below the road and climbs steps).
 * Null when every floor is below the street — the house is buried at the
 * front and no storey can host a porch (#274).
 */
export function entranceFloorIndex(floors: readonly Pick<FloorLayout, 'height'>[], streetY: number): number | null {
  let nearest: number | null = null;
  let nearestGap = Number.POSITIVE_INFINITY;
  for (let i = 0; i < floors.length; i++) {
    const gap = Math.abs(floorElevation(floors, i) - streetY);
    if (gap < nearestGap) {
      nearest = i;
      nearestGap = gap;
    }
  }
  if (nearest !== null && nearestGap <= STREET_TOLERANCE) return nearest;
  for (let i = 0; i < floors.length; i++) {
    if (floorElevation(floors, i) > streetY) return i;
  }
  return null;
}

export interface EntranceGeometry {
  floorIndex: number;
  /** World x of the recess sides, z of the front wall and the recess back. */
  x0: number;
  x1: number;
  frontZ: number;
  backZ: number;
  /** World Y of the porch floor, the soffit, and the street. */
  bottomY: number;
  topY: number;
  streetY: number;
}

export interface EntranceContext {
  width: number;
  /** Room depth (layout.height). */
  depth: number;
  floors: readonly Pick<FloorLayout, 'height'>[];
  terrain?: TerrainSpec;
  /** The corner cut out of the building (#727): the recess keeps a pier clear of it. */
  cutout?: FootprintCutout | undefined;
}

/** Why a recess can't be built; the Site panel shows the label (#274, #281). */
export type EntranceProblem = 'facade-too-narrow' | 'house-too-shallow' | 'no-street-storey' | 'too-low' | 'cutout-clash';

/** Read in the language shown (#1040). */
export const ENTRANCE_PROBLEM_LABELS: Readonly<Record<EntranceProblem, string>> = {
  get 'facade-too-narrow'() {
    return t('refusals.entranceTooNarrow');
  },
  get 'house-too-shallow'() {
    return t('refusals.entranceTooShallow');
  },
  get 'no-street-storey'() {
    return t('refusals.entranceNoStreetStorey');
  },
  get 'too-low'() {
    return t('refusals.entranceTooLow');
  },
  get 'cutout-clash'() {
    return t('refusals.entranceCutoutClash');
  },
};

/** The recess width the front wall can take: the spec's, trimmed to leave a pier either side. */
function fittedWidth(entrance: Pick<EntranceSpec, 'width'>, roomWidth: number): number {
  return Math.min(entrance.width, roomWidth - MIN_PIER * 2);
}

/** How far off-centre the (fitted) recess can go before it eats a pier. */
function maxEntranceCenter(entrance: Pick<EntranceSpec, 'width'>, roomWidth: number): number {
  return Math.max(0, roomWidth / 2 - MIN_PIER - fittedWidth(entrance, roomWidth) / 2);
}

/**
 * The offsets the recess can actually take on this front wall, given its
 * (fitted) width. The Site panel clamps its Offset field to this so the
 * value shown is the value built (#281).
 */
export function entranceOffsetRange(entrance: Pick<EntranceSpec, 'width'>, roomWidth: number): [number, number] {
  const maxCenter = toCentimetre(maxEntranceCenter(entrance, roomWidth));
  return [-maxCenter, maxCenter];
}

/**
 * How far the recess's back stands clear of the cut corner's edge, or
 * Infinity when the cut is nowhere near it. Below zero, the two clash.
 */
function cutGap(width: number, depth: number, center: number, ctx: EntranceContext): number {
  const notch = cutoutRect({ width: ctx.width, height: ctx.depth, cutout: ctx.cutout });
  if (
    !notch ||
    center - width / 2 - MIN_PIER >= notch.x1 ||
    center + width / 2 + MIN_PIER <= notch.x0 ||
    -ctx.depth / 2 >= notch.z1
  ) {
    return Infinity;
  }
  return notch.z0 - (-ctx.depth / 2 + depth);
}

function fitEntrance(
  entrance: EntranceSpec,
  ctx: EntranceContext
): { geometry: EntranceGeometry; problem: null } | { geometry: null; problem: EntranceProblem } {
  const width = fittedWidth(entrance, ctx.width);
  const depth = Math.min(entrance.depth, ctx.depth - MIN_HOUSE_BEHIND);
  if (width < ENTRANCE_LIMITS.width[0] - 1e-9) return { geometry: null, problem: 'facade-too-narrow' };
  if (depth < ENTRANCE_LIMITS.depth[0] - 1e-9) return { geometry: null, problem: 'house-too-shallow' };
  const maxCenter = maxEntranceCenter(entrance, ctx.width);
  const center = Math.max(-maxCenter, Math.min(maxCenter, entrance.offset ?? 0));
  if (cutGap(width, depth, center, ctx) < 0) return { geometry: null, problem: 'cutout-clash' };

  const streetY = streetLevel(ctx.terrain, ctx.depth);
  const floorIndex = entranceFloorIndex(ctx.floors, streetY);
  if (floorIndex === null) return { geometry: null, problem: 'no-street-storey' };
  const bottomY = floorElevation(ctx.floors, floorIndex);
  const eaves = floorElevation(ctx.floors, ctx.floors.length);
  // The back wall exists on the street storey only, so the porch stops at its
  // ceiling: past it the upper room would stand open to the street (#275, #587).
  const ceiling = bottomY + storeyHeight(ctx.floors[floorIndex]);
  const topY = Math.min(bottomY + (entrance.height ?? DEFAULT_ENTRANCE_HEIGHT), ceiling, eaves - 0.05);
  if (topY - bottomY < MIN_PORCH_HEIGHT) return { geometry: null, problem: 'too-low' };

  const frontZ = -ctx.depth / 2;
  return {
    geometry: { floorIndex, x0: center - width / 2, x1: center + width / 2, frontZ, backZ: frontZ + depth, bottomY, topY, streetY },
    problem: null,
  };
}

/**
 * Where the recess actually goes, fitted into the footprint: it keeps a pier
 * of front wall either side and a metre of house behind it, and its soffit
 * never rises above the building. Null when it can't be built; see
 * `entranceProblem` for why.
 */
export function entranceGeometry(entrance: EntranceSpec, ctx: EntranceContext): EntranceGeometry | null {
  return fitEntrance(entrance, ctx).geometry;
}

/** Why `entranceGeometry` is null for this spec, or null when it builds. */
export function entranceProblem(entrance: EntranceSpec, ctx: EntranceContext): EntranceProblem | null {
  return fitEntrance(entrance, ctx).problem;
}

/** `cutGap` for a spec as `fitEntrance` fits it. */
function entranceCutGap(entrance: EntranceSpec, ctx: EntranceContext): number {
  const width = fittedWidth(entrance, ctx.width);
  const depth = Math.min(entrance.depth, ctx.depth - MIN_HOUSE_BEHIND);
  const maxCenter = maxEntranceCenter(entrance, ctx.width);
  return cutGap(width, depth, Math.max(-maxCenter, Math.min(maxCenter, entrance.offset ?? 0)), ctx);
}

/**
 * Whether an edit (the porch, the cut or the size) newly runs the porch's
 * back wall into the cut corner's wall (#1144): it stands clear of the
 * notch, but by less than its own half thickness, and nearer than before.
 * The gap is the plan's alone, so a porch another problem keeps unbuilt
 * (a sloped street, a low storey) counts too: it builds once that is fixed.
 * A porch that clashed before, or none (`before` null), was clear. A porch
 * saved that close builds and loads as it was saved, and an edit that
 * leaves it no nearer is allowed.
 */
export function entranceNewlyNearCut(
  after: { entrance: EntranceSpec; ctx: EntranceContext },
  before: { entrance: EntranceSpec; ctx: EntranceContext } | null
): boolean {
  const gap = entranceCutGap(after.entrance, after.ctx);
  // Below zero the plain clash rule keeps it unbuilt.
  if (gap < 0 || gap >= INTERIOR_WALL_THICKNESS / 2) return false;
  const was = before ? entranceCutGap(before.entrance, before.ctx) : Infinity;
  return gap < (was < 0 ? Infinity : was) - 1e-9;
}

/**
 * The hole the recess cuts in one storey's front (north) wall, in that wall's
 * local frame (north wall local +x is world +x) — or null when the recess
 * doesn't cross the storey, which is every storey but the street one.
 */
export function entranceWallCut(
  geometry: EntranceGeometry,
  floors: readonly Pick<FloorLayout, 'height'>[],
  floorIndex: number
): { centerAlongWall: number; bottomFromFloor: number; width: number; height: number } | null {
  const floorY = floorElevation(floors, floorIndex);
  const top = floorY + storeyHeight(floors[floorIndex]);
  const cutBottom = Math.max(floorY, geometry.bottomY);
  // A cut through a whole storey would split its wall shape in two (bad for
  // earcut); keep a hairline of wall at the top so it stays one piece.
  const cutTop = Math.min(top - 0.01, geometry.topY);
  if (cutTop - cutBottom < 0.05) return null;
  return {
    centerAlongWall: (geometry.x0 + geometry.x1) / 2,
    bottomFromFloor: cutBottom - floorY,
    width: geometry.x1 - geometry.x0,
    height: cutTop - cutBottom,
  };
}

/**
 * Steps from the street up to the porch floor: count, rise and going. None
 * when the porch is level with the street, or a kerb below it (#274).
 */
export function entranceSteps(geometry: EntranceGeometry): { count: number; rise: number; going: number } {
  const total = geometry.bottomY - geometry.streetY;
  if (total < 0.1) return { count: 0, rise: 0, going: STEP_GOING };
  const count = Math.ceil(total / STEP_RISE);
  return { count, rise: total / count, going: STEP_GOING };
}

/** The interior wall closing the back of the recess; the door goes on it. */
export function entranceBackWall(geometry: EntranceGeometry): { x1: number; z1: number; x2: number; z2: number } {
  return { x1: geometry.x0, z1: geometry.backZ, x2: geometry.x1, z2: geometry.backZ };
}

/** The recess footprint on a plan: world x of its sides, z of the front wall and the recess back. */
export interface EntrancePlanOutline {
  x0: number;
  x1: number;
  frontZ: number;
  backZ: number;
}

/**
 * What the plan helpers read of a building: the `RoomLayout` fields the
 * recess is fitted to. `terrain` / `entrance` accept an explicit undefined
 * (absent) so callers can pass a layout's fields through without spreading.
 */
export interface EntranceBuilding extends Pick<RoomLayout, 'width' | 'height'> {
  terrain?: TerrainSpec | undefined;
  entrance?: EntranceSpec | undefined;
  floors: readonly Pick<FloorLayout, 'height'>[];
  cutout?: FootprintCutout | undefined;
}

/**
 * The recess as one storey's plan shows it (#285): the 2D view, minimap,
 * blueprint and the SVG / DXF exports notch the north edge across it, draw
 * its two cheeks and paint it as outside. Built on the fitted geometry and
 * the per-storey wall cut, so it is exactly the hole 3D cuts — a porch that
 * can't be built notches nothing, and only the storeys it crosses are
 * notched. Null otherwise.
 */
export function entrancePlanOutline(layout: EntranceBuilding, floorIndex: number): EntrancePlanOutline | null {
  if (!layout.entrance || floorIndex < 0 || floorIndex >= layout.floors.length) return null;
  const geometry = entranceGeometry(layout.entrance, {
    width: layout.width,
    depth: layout.height,
    cutout: layout.cutout,
    floors: layout.floors,
    ...(layout.terrain ? { terrain: layout.terrain } : {}),
  });
  if (!geometry || !entranceWallCut(geometry, layout.floors, floorIndex)) return null;
  const { x0, x1, frontZ, backZ } = geometry;
  return { x0, x1, frontZ, backZ };
}

/**
 * The recess as `hasCollisions` keep-out: furniture can't sit in the porch
 * any more than beyond the walls (#285). Empty when the storey has none.
 */
export function entranceKeepOut(layout: EntranceBuilding, floorIndex: number): KeepOutRect[] {
  const recess = entrancePlanOutline(layout, floorIndex);
  return recess ? [{ x0: recess.x0, x1: recess.x1, z0: recess.frontZ, z1: recess.backZ }] : [];
}

/** Pieces of a wall shorter than this, left either side of the porch, are dropped. */
const MIN_WALL_PIECE = 0.05;

/**
 * An interior wall with the part that crosses the recess taken out (#614):
 * the porch is outside, so no partition runs through it. Returns the wall
 * itself when it doesn't enter the recess (one along its edge doesn't), the
 * one or two pieces either side when it does — the second with a `-b` id
 * that isn't in `takenIds` (and is added to it) — and nothing when it lies
 * wholly inside.
 */
export function clipWallToPorch<W extends { id: string; x1: number; z1: number; x2: number; z2: number }>(
  wall: W,
  recess: EntrancePlanOutline | null,
  takenIds: Set<string> = new Set()
): W[] {
  if (!recess) return [wall];
  const dx = wall.x2 - wall.x1;
  const dz = wall.z2 - wall.z1;
  // Liang–Barsky: the parameter range of the wall within the recess.
  let t0 = 0;
  let t1 = 1;
  const clip = (p: number, q: number): boolean => {
    if (Math.abs(p) < 1e-12) return q >= 0;
    const r = q / p;
    if (p < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
    return t0 <= t1;
  };
  const inside =
    clip(-dx, wall.x1 - recess.x0) &&
    clip(dx, recess.x1 - wall.x1) &&
    clip(-dz, wall.z1 - recess.frontZ) &&
    clip(dz, recess.backZ - wall.z1);
  if (!inside || t1 - t0 < 1e-9) return [wall];
  // A wall along the recess edge only touches it: its middle isn't strictly inside.
  const tm = (t0 + t1) / 2;
  const mx = wall.x1 + dx * tm;
  const mz = wall.z1 + dz * tm;
  const eps = 1e-6;
  if (!(mx > recess.x0 + eps && mx < recess.x1 - eps && mz > recess.frontZ + eps && mz < recess.backZ - eps)) return [wall];
  const length = Math.hypot(dx, dz);
  const pieces: W[] = [];
  if (t0 * length >= MIN_WALL_PIECE) pieces.push({ ...wall, x2: wall.x1 + dx * t0, z2: wall.z1 + dz * t0 });
  if ((1 - t1) * length >= MIN_WALL_PIECE) {
    const piece = { ...wall, x1: wall.x1 + dx * t1, z1: wall.z1 + dz * t1 };
    if (pieces.length > 0) {
      let id = `${wall.id}-b`;
      for (let n = 2; takenIds.has(id) || id === wall.id; n++) id = `${wall.id}-b${n}`;
      takenIds.add(id);
      pieces.push({ ...piece, id });
    } else {
      pieces.push(piece);
    }
  }
  return pieces;
}

/**
 * Which storey a plan is of: the floor's index in the building, by identity
 * then by id (the 2D drag paints a copy of the active floor with in-flight
 * positions). -1 for a floor that isn't one of the building's storeys.
 */
export function planFloorIndex(floors: readonly Pick<FloorLayout, 'id'>[], floor: Pick<FloorLayout, 'id'>): number {
  const byIdentity = floors.findIndex((candidate) => candidate === floor);
  return byIdentity >= 0 ? byIdentity : floors.findIndex((candidate) => candidate.id === floor.id);
}
