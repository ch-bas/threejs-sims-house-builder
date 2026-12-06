import { MAX_ROOM_DIMENSION } from './constants';
import { cutoutRect, isInsideBuilding, rotatedHalfExtents, trimRectToCutout, type FootprintBuilding, type FootprintRect } from './footprint';
import { t } from './i18n';
import { isWallHung } from './mount-band';
import { isWallMounted } from './opening-snap';
import { LOT_MARGIN, gardenGroundY, groundHeightAt, hasNeighbourOn } from './site';
import { restingParent } from './stacking';
import { entranceGeometry, entranceSteps, type EntranceBuilding } from './street';
import type { Frontage, FurnitureItem, GroundCover, GroundKind, GroundPatch, NeighbourSide, NeighbourSpec, RoomLayout, TerrainSpec, Vec2 } from './types';

/**
 * Garden surfaces (#924): paving, gravel, a timber deck or a lawn, drawn as
 * rectangles on the lot outside the house. Pure: the validation the schema
 * uses, the rule the reducer and the plan's draw gesture share, and what the
 * plan, the exports and the 3D lot draw.
 *
 * A surface lies on the lot (the house plus `LOT_MARGIN` each way, the
 * front stopping at the wall where the pavement runs up to it), clear of the
 * building (the L's notch is open ground), the porch steps and the houses
 * along a party wall, and clear of every other surface. A rectangle drawn
 * across any of them keeps its largest part beside it, as a zone does across
 * the cut corner.
 */

export const GROUND_KINDS: readonly GroundKind[] = ['paving', 'gravel', 'deck', 'lawn'];

export const GROUND_LABELS: Record<GroundKind, string> = {
  paving: 'Paving',
  gravel: 'Gravel',
  deck: 'Timber deck',
  lawn: 'Lawn',
};

/** The plan's fill and edge per kind: the on-screen plan, the blueprint and the SVG. */
export const GROUND_PLAN_COLORS: Record<GroundKind, { fill: string; edge: string }> = {
  paving: { fill: '#dcd6ca', edge: '#8f887a' },
  gravel: { fill: '#d3c8ae', edge: '#8c7f62' },
  deck: { fill: '#c49a6c', edge: '#7a5634' },
  lawn: { fill: '#b5d79a', edge: '#5f8f45' },
};

export const MAX_GROUNDS = 32;
/** The smallest surface, in either direction (m). */
export const MIN_GROUND_SIZE = 0.3;
/** Corners of a drawn surface round to this grid (m). */
const GROUND_GRID = 0.1;
/** A drawn corner this close to a wall line of the house lands on it, so a patio sits flush. */
const WALL_SNAP = 0.2;
/** The porch steps' start: three/room-builder's FOUNDATION_OVERHANG, the plinth ledge. */
const PLINTH_LEDGE = 0.35;

export type GroundRect = Pick<GroundPatch, 'x' | 'z' | 'w' | 'd'>;

/** What the rule reads of a house: its footprint, porch, party walls and frontage. */
export interface GroundSite extends EntranceBuilding {
  neighbours?: NeighbourSpec | undefined;
  frontage?: Frontage | undefined;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function isGroundKind(value: unknown): value is GroundKind {
  return GROUND_KINDS.includes(value as GroundKind);
}

/** What may stand over a surface (#1117): lib/extensions.ts builds it. */
export const GROUND_COVERS: readonly GroundCover[] = ['pergola', 'carport'];

export function isGroundCover(value: unknown): value is GroundCover {
  return GROUND_COVERS.includes(value as GroundCover);
}

/** A well-formed surface: a known kind and a sane rectangle. Where it lies is `fitGround`'s question. */
export function isGroundPatch(value: unknown): value is GroundPatch {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === 'string' &&
    v.id.length > 0 &&
    isGroundKind(v.kind) &&
    isFiniteNumber(v.x) &&
    isFiniteNumber(v.z) &&
    isFiniteNumber(v.w) &&
    isFiniteNumber(v.d) &&
    Math.abs(v.x) <= MAX_ROOM_DIMENSION * 2 &&
    Math.abs(v.z) <= MAX_ROOM_DIMENSION * 2 &&
    v.w > 0 &&
    v.d > 0 &&
    v.w <= MAX_ROOM_DIMENSION * 2 &&
    v.d <= MAX_ROOM_DIMENSION * 2
  );
}

/** The lot surfaces may cover: the house and `LOT_MARGIN` around it, the front ending at the wall on a pavement frontage. */
export function groundLot(site: Pick<GroundSite, 'width' | 'height' | 'frontage'>): FootprintRect {
  const hw = site.width / 2;
  const hd = site.height / 2;
  return {
    x0: -hw - LOT_MARGIN,
    x1: hw + LOT_MARGIN,
    z0: site.frontage === 'pavement' ? -hd : -hd - LOT_MARGIN,
    z1: hd + LOT_MARGIN,
  };
}

/** The building as rectangles: the whole one, or the two wings of the L. */
export function buildingRects(site: Pick<GroundSite, 'width' | 'height' | 'cutout'>): FootprintRect[] {
  const hw = site.width / 2;
  const hd = site.height / 2;
  const notch = cutoutRect(site);
  if (!notch) return [{ x0: -hw, x1: hw, z0: -hd, z1: hd }];
  const north = notch.z0 <= -hd;
  const east = notch.x1 >= hw;
  const beside = east ? { x0: -hw, x1: notch.x0 } : { x0: notch.x1, x1: hw };
  return north
    ? [{ x0: -hw, x1: hw, z0: notch.z1, z1: hd }, { ...beside, z0: -hd, z1: notch.z1 }]
    : [{ x0: -hw, x1: hw, z0: -hd, z1: notch.z0 }, { ...beside, z0: notch.z0, z1: hd }];
}

/** The porch's flight down to the street, from the plinth ledge out (#204). */
function porchStepsRect(site: GroundSite): FootprintRect | null {
  if (!site.entrance) return null;
  const geometry = entranceGeometry(site.entrance, {
    width: site.width,
    depth: site.height,
    cutout: site.cutout,
    floors: site.floors,
    ...(site.terrain ? { terrain: site.terrain } : {}),
  });
  if (!geometry) return null;
  const steps = entranceSteps(geometry);
  if (steps.count === 0) return null;
  const landingZ = geometry.floorIndex === 0 ? geometry.frontZ - PLINTH_LEDGE : geometry.frontZ;
  return { x0: geometry.x0, x1: geometry.x1, z0: landingZ - steps.count * steps.going, z1: geometry.frontZ };
}

/**
 * How far back from the front wall the row of houses beside a party wall
 * reaches: the next-door house matches ours; further along a street they
 * run up to 15 % deeper, between 4 and 12 m (lib/street-row.ts).
 */
function neighbourRowDepth(site: Pick<GroundSite, 'height' | 'neighbours'>): number {
  const depth = site.height;
  return site.neighbours?.street === true ? Math.max(depth, Math.min(12, Math.max(4, depth * 1.15))) : depth;
}

/** What a blocker is, for the reason a drag on it lays nothing. */
export type BlockerReason = 'on-house' | 'on-steps' | 'by-neighbour';

/** Everything a surface keeps clear of, each with why; balconies (#1117) read the neighbours' row from it. */
export function labelledBlockers(site: GroundSite): Array<{ rect: FootprintRect; reason: BlockerReason }> {
  const hw = site.width / 2;
  const hd = site.height / 2;
  const lot = groundLot(site);
  const blockers = buildingRects(site).map((rect) => ({ rect, reason: 'on-house' as const }));
  const steps = porchStepsRect(site);
  const all: Array<{ rect: FootprintRect; reason: BlockerReason }> = [...blockers, ...(steps ? [{ rect: steps, reason: 'on-steps' as const }] : [])];
  const rowBack = -hd + neighbourRowDepth(site);
  for (const side of ['west', 'east'] as const satisfies readonly NeighbourSide[]) {
    if (!hasNeighbourOn(site.neighbours, side)) continue;
    const rect = side === 'east' ? { x0: hw, x1: lot.x1, z0: lot.z0, z1: rowBack } : { x0: lot.x0, x1: -hw, z0: lot.z0, z1: rowBack };
    all.push({ rect, reason: 'by-neighbour' });
  }
  return all;
}

/** Everything a surface keeps clear of: the building, the porch steps, the houses beside ours. */
export function groundBlockers(site: GroundSite): FootprintRect[] {
  return labelledBlockers(site).map(({ rect }) => rect);
}

/** Drops binary float noise (2.9999999999 → 3). */
function trimNoise(value: number): number {
  return Math.round(value * 1e9) / 1e9;
}

function sameRect(a: GroundRect, b: GroundRect): boolean {
  return Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.z - b.z) < 1e-9 && Math.abs(a.w - b.w) < 1e-9 && Math.abs(a.d - b.d) < 1e-9;
}

/**
 * Where a surface can lie: inside the lot, its largest part clear of each
 * blocker in turn, or null when what is left is under `MIN_GROUND_SIZE`. A
 * rectangle that already fits comes back with the same values, so a re-fit
 * changes nothing. Other surfaces are `overlapsGround`'s question.
 */
export function fitGround(rect: GroundRect, site: GroundSite): GroundRect | null {
  const fitted = fitGroundOrWhy(rect, site);
  return 'rect' in fitted ? fitted.rect : null;
}

/** `fitGround`, or what left too little: the lot's edge, the pavement, the house, the steps, a neighbour. */
function fitGroundOrWhy(rect: GroundRect, site: GroundSite): { rect: GroundRect } | { refusal: GroundRefusal } {
  if (![rect.x, rect.z, rect.w, rect.d].every(isFiniteNumber) || !(rect.w > 0) || !(rect.d > 0)) return { refusal: 'too-small' };
  const lot = groundLot(site);
  const x0 = Math.max(lot.x0, rect.x);
  const z0 = Math.max(lot.z0, rect.z);
  const x1 = Math.min(lot.x1, rect.x + rect.w);
  const z1 = Math.min(lot.z1, rect.z + rect.d);
  if (!(x1 - x0 >= MIN_GROUND_SIZE) || !(z1 - z0 >= MIN_GROUND_SIZE)) {
    // Past the front wall on a pavement frontage is the street; anywhere else past the lot is off it.
    const street = site.frontage === 'pavement' && rect.z < lot.z0 && x1 - x0 >= MIN_GROUND_SIZE;
    return { refusal: street ? 'on-pavement' : 'off-lot' };
  }
  let fitted: GroundRect | null = { x: trimNoise(x0), z: trimNoise(z0), w: trimNoise(x1 - x0), d: trimNoise(z1 - z0) };
  for (const blocker of labelledBlockers(site)) {
    fitted = trimRectToCutout(fitted, blocker.rect);
    if (!fitted || fitted.w < MIN_GROUND_SIZE || fitted.d < MIN_GROUND_SIZE) return { refusal: blocker.reason };
  }
  const result = { x: trimNoise(fitted.x), z: trimNoise(fitted.z), w: trimNoise(fitted.w), d: trimNoise(fitted.d) };
  return { rect: sameRect(result, rect) ? { x: rect.x, z: rect.z, w: rect.w, d: rect.d } : result };
}

/** Whether a stored surface lies where the rule lets it, unchanged. A resized house or a new porch can cover one. */
export function groundFits(rect: GroundRect, site: GroundSite): boolean {
  const fitted = fitGround(rect, site);
  return fitted !== null && sameRect(fitted, rect);
}

/**
 * Why a stored surface isn't drawn (the house was resized, a porch or a
 * neighbour came, the lot shrank), or null when it is: what a drag there
 * would be refused for, else what trims it first: the lot's edge, then the
 * blocker it lies on. A stored surface (`rect` with the id of one of
 * `site.grounds`) that fits but lies under a later drawn one is 'on-surface'
 * (#1140).
 */
export function groundMisfit(
  rect: GroundRect & { id?: string },
  site: GroundSite & { grounds?: readonly GroundPatch[] | undefined }
): Exclude<GroundRefusal, 'too-many'> | null {
  const fitted = fitGroundOrWhy(rect, site);
  if (!('rect' in fitted)) return fitted.refusal === 'on-surface' || fitted.refusal === 'too-many' ? null : fitted.refusal;
  if (sameRect(fitted.rect, rect)) {
    const grounds = site.grounds ?? [];
    const index = rect.id === undefined ? -1 : grounds.findIndex((ground) => ground.id === rect.id);
    return index >= 0 && !isDrawn(grounds, index, site, new Map()) ? 'on-surface' : null;
  }
  const lot = groundLot(site);
  const eps = 1e-9;
  if (rect.z < lot.z0 - eps && site.frontage === 'pavement') return 'on-pavement';
  if (rect.x < lot.x0 - eps || rect.z < lot.z0 - eps || rect.x + rect.w > lot.x1 + eps || rect.z + rect.d > lot.z1 + eps) return 'off-lot';
  const on = labelledBlockers(site).find(({ rect: b }) => groundsOverlap(rect, { x: b.x0, z: b.z0, w: b.x1 - b.x0, d: b.z1 - b.z0 }));
  return on?.reason ?? 'off-lot';
}

/** `groundMisfit`'s reasons, as the Garden panel lists a surface it doesn't draw; read in the language shown (#1040). */
export const GROUND_MISFIT_NOTES: Readonly<Record<NonNullable<ReturnType<typeof groundMisfit>>, string>> = {
  get 'too-small'() {
    return t('refusals.groundNoteTooSmall');
  },
  get 'on-house'() {
    return t('refusals.groundNoteOnHouse');
  },
  get 'on-steps'() {
    return t('refusals.groundNoteOnSteps');
  },
  get 'by-neighbour'() {
    return t('refusals.groundNoteByNeighbour');
  },
  get 'off-lot'() {
    return t('refusals.groundNoteOffLot', { margin: LOT_MARGIN });
  },
  get 'on-pavement'() {
    return t('refusals.groundNoteOnPavement');
  },
  get 'on-surface'() {
    return t('refusals.groundNoteOnSurface');
  },
};

/** Whether two rectangles share any area (touching edges don't). */
export function groundsOverlap(a: GroundRect, b: GroundRect): boolean {
  const eps = 1e-9;
  return a.x < b.x + b.w - eps && b.x < a.x + a.w - eps && a.z < b.z + b.d - eps && b.z < a.z + a.d - eps;
}

/** Whether `rect` lies on another surface than `exceptId`. */
export function overlapsGround(rect: GroundRect, grounds: readonly GroundPatch[], exceptId?: string): boolean {
  return grounds.some((ground) => ground.id !== exceptId && groundsOverlap(rect, ground));
}

/** A corner on the grid, or on a wall line of the house when it's within `WALL_SNAP` of one. */
function snapCorner(value: number, lines: readonly number[]): number {
  for (const line of lines) if (Math.abs(value - line) <= WALL_SNAP) return line;
  return trimNoise(Math.round(value / GROUND_GRID) * GROUND_GRID);
}

/** The house's wall lines along x (`axis` 'x') or z, the L's notch included. */
function wallLines(site: Pick<GroundSite, 'width' | 'height' | 'cutout'>, axis: 'x' | 'z'): number[] {
  const half = axis === 'x' ? site.width / 2 : site.height / 2;
  const notch = cutoutRect(site);
  const lines = [-half, half];
  if (notch) lines.push(...(axis === 'x' ? [notch.x0, notch.x1] : [notch.z0, notch.z1]));
  return lines;
}

/**
 * The surface spanned by two dragged corners (any order): each corner on the
 * grid or a wall line, then fitted to the lot (`fitGround`). The plan's draw
 * gesture previews and commits this.
 */
export function groundFromCorners(a: Vec2, b: Vec2, site: GroundSite): GroundRect | null {
  const snapped = snappedCorners(a, b, site);
  return snapped && fitGround(snapped, site);
}

/** The dragged rectangle with its corners snapped, or null when it is under `MIN_GROUND_SIZE`. */
function snappedCorners(a: Vec2, b: Vec2, site: GroundSite): GroundRect | null {
  const xs = wallLines(site, 'x');
  const zs = wallLines(site, 'z');
  const x0 = snapCorner(Math.min(a.x, b.x), xs);
  const x1 = snapCorner(Math.max(a.x, b.x), xs);
  const z0 = snapCorner(Math.min(a.z, b.z), zs);
  const z1 = snapCorner(Math.max(a.z, b.z), zs);
  if (!(x1 - x0 >= MIN_GROUND_SIZE) || !(z1 - z0 >= MIN_GROUND_SIZE)) return null;
  return { x: x0, z: z0, w: trimNoise(x1 - x0), d: trimNoise(z1 - z0) };
}

/** Why a drawn rectangle adds nothing, for the plan to say. */
export type GroundRefusal = 'too-small' | 'on-house' | 'on-steps' | 'by-neighbour' | 'off-lot' | 'on-pavement' | 'on-surface' | 'too-many';

/** Why a drawn surface isn't laid, in the language shown (#1040). */
export const GROUND_REFUSAL_MESSAGES: Readonly<Record<GroundRefusal, string>> = {
  get 'too-small'() {
    return t('refusals.groundTooSmall');
  },
  get 'on-house'() {
    return t('refusals.groundOnHouse');
  },
  get 'on-steps'() {
    return t('refusals.groundOnSteps');
  },
  get 'by-neighbour'() {
    return t('refusals.groundByNeighbour');
  },
  get 'off-lot'() {
    return t('refusals.groundOffLot', { margin: LOT_MARGIN });
  },
  get 'on-pavement'() {
    return t('refusals.groundOnPavement');
  },
  get 'on-surface'() {
    return t('refusals.groundOnSurface');
  },
  get 'too-many'() {
    return t('refusals.groundTooMany', { max: MAX_GROUNDS });
  },
};

/**
 * What the draw gesture commits for corners `a`, `b` on this house: the
 * fitted rectangle, or why there is none. The reducer re-checks the same rule.
 */
export function drawnGround(a: Vec2, b: Vec2, site: GroundSite & { grounds?: readonly GroundPatch[] | undefined }): { rect: GroundRect } | { refusal: GroundRefusal } {
  // The cap counts every stored surface, covered ones too: they are kept in
  // the save and listed in the panel, where they can be removed.
  if ((site.grounds ?? []).length >= MAX_GROUNDS) return { refusal: 'too-many' };
  const snapped = snappedCorners(a, b, site);
  if (!snapped) return { refusal: 'too-small' };
  const fitted = fitGroundOrWhy(snapped, site);
  if (!('rect' in fitted)) return fitted;
  // Only a surface that is drawn blocks: one the house now covers doesn't.
  if (overlapsGround(fitted.rect, shownGrounds(site))) return { refusal: 'on-surface' };
  return fitted;
}

/**
 * Whether stored surface `index` is drawn: it fits the house as it stands
 * and lies under no later drawn surface: the later stored one wins (#1140).
 * A surface the house covers is kept, and a later one may be drawn where it
 * lay; when the house shrinks back the one drawn since, which the player
 * last saw there, stays and the older one stays hidden, in any edit order.
 * `memo` keeps the answers of one pass; only surfaces that overlap are asked.
 */
function isDrawn(grounds: readonly GroundPatch[], index: number, site: GroundSite, memo: Map<number, boolean>): boolean {
  const known = memo.get(index);
  if (known !== undefined) return known;
  const ground = grounds[index]!;
  let drawn = groundFits(ground, site);
  for (let i = grounds.length - 1; drawn && i > index; i--) {
    if (groundsOverlap(ground, grounds[i]!) && isDrawn(grounds, i, site, memo)) drawn = false;
  }
  memo.set(index, drawn);
  return drawn;
}

/** The surfaces to draw (`isDrawn`): those that fit the house as it stands, clear of each other. Same array when all are. */
export function shownGrounds(layout: GroundSite & { grounds?: readonly GroundPatch[] | undefined }): readonly GroundPatch[] {
  const grounds = layout.grounds ?? [];
  if (grounds.length === 0) return grounds;
  const memo = new Map<number, boolean>();
  const shown = grounds.filter((_ground, index) => isDrawn(grounds, index, layout, memo));
  return shown.length === grounds.length ? grounds : shown;
}

/** The surface under a point, last drawn first, or null. */
export function groundAt(grounds: readonly GroundPatch[], x: number, z: number): GroundPatch | null {
  for (let i = grounds.length - 1; i >= 0; i--) {
    const ground = grounds[i]!;
    if (x >= ground.x && x <= ground.x + ground.w && z >= ground.z && z <= ground.z + ground.d) return ground;
  }
  return null;
}

/** Whether a disc of `radius` at (x, z) reaches onto any of the surfaces. */
export function discOnGround(grounds: readonly GroundRect[], x: number, z: number, radius: number): boolean {
  return grounds.some((g) => x + radius > g.x && x - radius < g.x + g.w && z + radius > g.z && z - radius < g.z + g.d);
}

/** A timber deck stands this far proud of the ground (m): one low step up. */
export const DECK_RISE = 0.15;

/** How far each kind stands proud of the ground: the deck is raised, the rest lie in it. */
export const GROUND_RISE: Readonly<Record<GroundKind, number>> = { paving: 0, gravel: 0, deck: DECK_RISE, lawn: 0 };

/** A deck's boards lie this far under where garden items stand on them, so nothing z-fights an item's base. */
export const DECK_BOARD_GAP = 0.004;

/** The ground floor's datum: the floor a deck against the house is laid level with. */
const FLOOR_DATUM = 0;
/** Ground this little over the datum still counts as level with it: a flat site. */
const DATUM_TOLERANCE = 0.01;

/**
 * A surface as it is laid. `level` is set on a raised surface against the
 * house (within the plinth's band of the walls): a level platform whose
 * items stand at the ground floor's datum, its boards `DECK_BOARD_GAP` under
 * it, so it never stands above the floor or over a door's foot; on a lot
 * falling away from the house it is a raised terrace. Without `level` a
 * raised surface stands its rise over the slope.
 */
export interface LaidGround extends GroundPatch {
  level?: number;
}

/** The gap between a surface and a rectangle (0 when they touch or overlap). */
function rectGap(a: GroundRect, b: FootprintRect): number {
  const dx = Math.max(b.x0 - (a.x + a.w), a.x - b.x1, 0);
  const dz = Math.max(b.z0 - (a.z + a.d), a.z - b.z1, 0);
  return Math.hypot(dx, dz);
}

/**
 * Where items stand on a raised surface against the house: the floor's
 * datum. Undefined for one that stands its rise over the slope: away from
 * the house, a kind that lies in the ground, or where the hill beside the
 * house rises over the floor (a level deck would be buried in it; the
 * floor's doors there are under the ground already).
 */
export function deckLevel(
  ground: GroundRect & { kind: GroundKind },
  site: Pick<GroundSite, 'width' | 'height' | 'terrain'> & { cutout?: FootprintBuilding['cutout'] }
): number | undefined {
  if (GROUND_RISE[ground.kind] <= 0) return undefined;
  const house = buildingRects({ width: site.width, height: site.height, cutout: site.cutout ?? undefined });
  if (!house.some((rect) => rectGap(ground, rect) <= PLINTH_LEDGE + 1e-9)) return undefined;
  const halfDepth = site.height / 2;
  // The slope is linear in z: its highest point under the deck is at an edge.
  const highest = Math.max(groundHeightAt(site.terrain, ground.z, halfDepth), groundHeightAt(site.terrain, ground.z + ground.d, halfDepth));
  return highest > FLOOR_DATUM + DATUM_TOLERANCE ? undefined : FLOOR_DATUM;
}

function laid(ground: GroundPatch, site: Parameters<typeof deckLevel>[1]): LaidGround {
  const level = deckLevel(ground, site);
  return level === undefined ? ground : { ...ground, level };
}

/** The shown surfaces as they are laid: what the 3D lot, the GLB and the walk world build. */
export function laidGrounds(layout: GroundSite & { grounds?: readonly GroundPatch[] | undefined }): LaidGround[] {
  return shownGrounds(layout).map((ground) => laid(ground, layout));
}

/** Where an item on `ground` stands at depth z: its level, or its rise over the slope. */
export function standOnGround(ground: LaidGround, terrain: TerrainSpec | undefined, halfDepth: number, z: number): number {
  return ground.level ?? groundHeightAt(terrain, z, halfDepth) + GROUND_RISE[ground.kind];
}

type SceneEntry = [GroundKind, number, number, number, number, number?];

/** What the 3D lot and the GLB build the surfaces from: kind, rectangle and level of each shown one. */
export function groundsSceneKey(layout: GroundSite & { grounds?: readonly GroundPatch[] | undefined }): string {
  const shown = laidGrounds(layout);
  if (shown.length === 0) return '';
  return JSON.stringify(shown.map(({ kind, x, z, w, d, level }): SceneEntry => (level === undefined ? [kind, x, z, w, d] : [kind, x, z, w, d, level])));
}

/** The surfaces a `groundsSceneKey` names, for an effect keyed on it (ids are not part of the picture). */
export function groundsFromSceneKey(key: string): LaidGround[] {
  if (key === '') return [];
  return (JSON.parse(key) as SceneEntry[]).map(([kind, x, z, w, d, level], index) => ({ id: `shown-${index}`, kind, x, z, w, d, ...(level !== undefined ? { level } : {}) }));
}

/** The raised surfaces of a `groundsSceneKey`, as one: all that garden items' heights read of the surfaces. */
export function raisedGroundsKey(groundsKey: string): string {
  if (groundsKey === '') return '';
  const raised = (JSON.parse(groundsKey) as SceneEntry[]).filter(([kind]) => GROUND_RISE[kind] > 0);
  return raised.length === 0 ? '' : JSON.stringify(raised);
}

/**
 * What the garden ground reads of a house: the footprint and slope, the
 * stored surfaces, and what decides which of them are drawn. A caller that
 * passes only the shown surfaces may leave the rest out: a surface that fits
 * the whole rule also fits any part of it.
 */
export interface GardenStandSite extends FootprintBuilding, Pick<GroundSite, 'terrain' | 'entrance' | 'neighbours' | 'frontage'> {
  floors?: GroundSite['floors'] | undefined;
  grounds?: readonly GroundPatch[] | undefined;
}

/**
 * Where an item stands on the drawn raised surface under (x, z), or null off
 * one (a surface that lies in the ground counts as off). Last drawn first,
 * as `groundAt`; only a surface under the point, and what overlaps it, is
 * checked against the rule (`isDrawn`), so a lot full of surfaces costs
 * nothing away from them.
 */
export function groundStandAt(site: GardenStandSite, x: number, z: number): number | null {
  return groundStander(site)(x, z);
}

/** `groundStandAt` for one site, its answers about which surfaces are drawn kept across points. */
function groundStander(site: GardenStandSite): (x: number, z: number) => number | null {
  const grounds = site.grounds ?? [];
  let fitSite: GroundSite | null = null;
  const memo = new Map<number, boolean>();
  return (x, z) => {
    for (let i = grounds.length - 1; i >= 0; i--) {
      const ground = grounds[i]!;
      if (x < ground.x || x > ground.x + ground.w || z < ground.z || z > ground.z + ground.d) continue;
      fitSite ??= { ...site, cutout: site.cutout ?? undefined, floors: site.floors ?? [] };
      if (!isDrawn(grounds, i, fitSite, memo)) continue;
      if (GROUND_RISE[ground.kind] <= 0) return null;
      return standOnGround(laid(ground, fitSite), site.terrain, site.height / 2, z);
    }
    return null;
  };
}

/**
 * Whether an item outside the walls on the ground storey stands on the
 * garden (#665, #1142): the garden pieces, and anything else standing on
 * the ground there, a bistro table, a flowerpot, a chair or a person on a
 * deck. Not a door, a window or a wall camera (fitted to a wall), nor a
 * hung piece (its height is the storey's).
 */
export function standsOnGarden(item: Partial<Pick<FurnitureItem, 'category' | 'type'>>): boolean {
  if (item.category === 'outdoor') return true;
  return item.type === undefined || !(isWallMounted(item.type) || isWallHung(item.type));
}

/**
 * Where a garden item stands (#665, #924): `gardenGroundY`'s slope, or the
 * highest raised surface under its footprint (its centre and the corners of
 * its turned box), whichever is higher. Null for anything that stands on
 * its storey's floor (inside, upstairs, or not `standsOnGarden`), and on a
 * flat site off any deck, where the ground is the ground floor's datum.
 * Every reader of the garden ground goes through this one.
 */
export function gardenStandY(
  item: Partial<Pick<FurnitureItem, 'category' | 'type' | 'width' | 'depth' | 'rotation'>>,
  floorIndex: number,
  at: Vec2,
  site: GardenStandSite
): number | null {
  if (!standsOnGarden(item)) return null;
  const slope = gardenGroundY(floorIndex, at, site);
  if (floorIndex !== 0 || !site.grounds?.length) return slope;
  if (isInsideBuilding(site, at.x, at.z)) return null;
  const samples: Vec2[] = [at];
  if (item.width !== undefined && item.depth !== undefined) {
    const { halfW, halfD } = rotatedHalfExtents({ width: item.width, depth: item.depth, ...(item.rotation !== undefined ? { rotation: item.rotation } : {}) });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) samples.push({ x: at.x + sx * halfW, z: at.z + sz * halfD });
  }
  const standAt = groundStander(site);
  let best: number | null = null;
  for (const point of samples) {
    const y = standAt(point.x, point.z);
    if (y !== null && (best === null || y > best)) best = y;
  }
  return best === null ? slope : Math.max(best, slope ?? FLOOR_DATUM);
}

/**
 * The garden ground under an item's stack (#1142): a piece resting on
 * another (#1115) is carried by it, so it reads its parent's stand height,
 * at the parent's place and footprint; anything else its own
 * (`gardenStandY`). Null where the stack stands on the storey's floor. Add
 * `restElevation` for the surface it rests on. The scene, labels, lamps,
 * GLB, ghost and drag all stand a resting piece through this one.
 */
export function stackStandY(
  item: Pick<FurnitureItem, 'id'> & Partial<Pick<FurnitureItem, 'restsOn' | 'category' | 'type' | 'width' | 'depth' | 'rotation' | 'position'>>,
  items: readonly FurnitureItem[],
  floorIndex: number,
  site: GardenStandSite
): number | null {
  const parent = restingParent(item, items);
  const base = parent ?? item;
  return base.position ? gardenStandY(base, floorIndex, base.position, site) : null;
}

/** The world bounds of the shown surfaces, or null with none. */
export function groundsBounds(grounds: readonly GroundRect[]): FootprintRect | null {
  if (grounds.length === 0) return null;
  return {
    x0: Math.min(...grounds.map((g) => g.x)),
    x1: Math.max(...grounds.map((g) => g.x + g.w)),
    z0: Math.min(...grounds.map((g) => g.z)),
    z1: Math.max(...grounds.map((g) => g.z + g.d)),
  };
}

/** Area in m². */
export function groundArea(rect: GroundRect): number {
  return rect.w * rect.d;
}

// ---------------------------------------------------------------------------
// The reducer's edits: each returns `layout` itself when refused or unchanged.
// ---------------------------------------------------------------------------

/** What an edit may change: the kind, the rectangle, or both. */
export type GroundPatchEdit = Partial<Omit<GroundPatch, 'id'>>;

function withGrounds(layout: RoomLayout, grounds: GroundPatch[]): RoomLayout {
  if (grounds.length > 0) return { ...layout, grounds };
  const { grounds: _none, ...rest } = layout;
  return rest;
}

/** `layout` with `ground` added where the rule lets it lie, or `layout` itself when it can't. */
export function withGroundAdded(layout: RoomLayout, ground: GroundPatch): RoomLayout {
  const grounds = layout.grounds ?? [];
  if (grounds.length >= MAX_GROUNDS || !isGroundPatch(ground) || grounds.some((entry) => entry.id === ground.id)) return layout;
  const rect = fitGround(ground, layout);
  if (!rect || overlapsGround(rect, shownGrounds(layout))) return layout;
  return withGrounds(layout, [...grounds, { id: ground.id, kind: ground.kind, ...rect, ...(isGroundCover(ground.cover) ? { cover: ground.cover } : {}) }]);
}

/**
 * `layout` with surface `id` changed. A new rectangle is fitted as an added
 * one is; a kind change alone keeps one the house now covers, so it can still
 * be re-laid or removed.
 */
export function withGroundUpdated(layout: RoomLayout, id: string, edit: GroundPatchEdit): RoomLayout {
  const grounds = layout.grounds ?? [];
  const current = grounds.find((ground) => ground.id === id);
  if (!current) return layout;
  const merged: GroundPatch = { ...current, ...edit, id };
  if (!isGroundPatch(merged)) return layout;
  const moved = merged.x !== current.x || merged.z !== current.z || merged.w !== current.w || merged.d !== current.d;
  let next = merged;
  const before = shownGrounds(layout);
  if (moved) {
    const rect = fitGround(merged, layout);
    if (!rect || overlapsGround(rect, before, id)) return layout;
    next = { ...merged, ...rect };
  }
  if (next.kind === current.kind && next.cover === current.cover && sameRect(next, current)) return layout;
  const result = withGrounds(layout, grounds.map((ground) => (ground.id === id ? next : ground)));
  if (moved) {
    // Moving it off a surface hidden under it (#1140) would bring that one back over another that is drawn.
    const after = new Set(shownGrounds(result).map((ground) => ground.id));
    if (before.some((ground) => ground.id !== id && !after.has(ground.id))) return layout;
  }
  return result;
}

export function withGroundRemoved(layout: RoomLayout, id: string): RoomLayout {
  const grounds = layout.grounds ?? [];
  if (!grounds.some((ground) => ground.id === id)) return layout;
  return withGrounds(layout, grounds.filter((ground) => ground.id !== id));
}

const GROUND_KEYS: readonly string[] = ['id', 'kind', 'x', 'z', 'w', 'd', 'cover'] satisfies readonly (keyof GroundPatch)[];
const MAX_GROUND_ID_LENGTH = 128;

/**
 * The schema's repair: a stored list is never refused, it keeps the
 * well-formed surfaces with only their own keys, the first of each id, up to
 * `MAX_GROUNDS`. Where each lies is not re-fitted: a save loads as stored,
 * and one the house now covers just isn't drawn (`shownGrounds`). Returns
 * the same array when nothing needed repair, undefined when nothing is left.
 */
export function repairGrounds(value: unknown): GroundPatch[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set<string>();
  let changed = false;
  const kept: GroundPatch[] = [];
  for (const entry of value as unknown[]) {
    if (kept.length >= MAX_GROUNDS || !isGroundPatch(entry) || entry.id.length > MAX_GROUND_ID_LENGTH || seen.has(entry.id)) {
      changed = true;
      continue;
    }
    seen.add(entry.id);
    // An unknown cover (#1117) goes; the surface stays.
    const coverOk = entry.cover === undefined || isGroundCover(entry.cover);
    if (coverOk && Object.keys(entry).every((key) => GROUND_KEYS.includes(key))) {
      kept.push(entry);
    } else {
      changed = true;
      kept.push({ id: entry.id, kind: entry.kind, x: entry.x, z: entry.z, w: entry.w, d: entry.d, ...(isGroundCover(entry.cover) ? { cover: entry.cover } : {}) });
    }
  }
  if (kept.length === 0) return undefined;
  return changed ? kept : (value as GroundPatch[]);
}
