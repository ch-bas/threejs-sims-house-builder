import { stairRise, storeyHeight } from './storeys';
import type { FloorLayout, FurnitureItem, RoomLayout, StairsShape } from './types';

/**
 * Stair layout (#205), shared by the stair builder and the stairwell cut so
 * the hole above always matches the steps below.
 *
 * Local frame (before the item's rotation): the flight starts at z = −depth/2
 * and climbs toward +z, like the straight builder. A winder is a half-turn
 * dog-leg: the up flight climbs the −x half, a fan of winders turns through
 * 180° at the +z end, and the return flight comes back down the +x half.
 * The landing shapes (#1180) turn the same way (toward +x, the climber's
 * left; `mirrored` turns them right) on one flat landing instead of a fan:
 * an L climbs the −x side, lands in the far −x corner and goes on along +x
 * across the far end; a U lands across the whole far end and comes back
 * down the +x half like a winder.
 */
export const STAIR_STEP_COUNT = 14;
export const WINDER_TREADS = 6;
export const STAIRS_SHAPES: readonly StairsShape[] = ['straight', 'winder', 'l-landing', 'u-landing'];
/** Longest lead-in: the return flight keeps at least one step. */
export const MAX_STAIRS_LEAD_IN = STAIR_STEP_COUNT - WINDER_TREADS - 2;
/**
 * Clear headroom over the pitch line (UK Approved Document K). The floor
 * above only needs cutting where a step comes within this of it.
 */
export const STAIR_HEADROOM = 2.0;
/** Clearance around the cut, like the old whole-footprint hole. */
const HOLE_MARGIN = 0.05;
/**
 * Shortest tread a winder keeps (#278): the going of each flight step and
 * the radius of the fan. The schema accepts any dims down to 0.1 m, so a
 * winder that is too shallow for its width has its fan clamped to what the
 * depth leaves, and one too shallow even for that lays out straight.
 */
export const MIN_WINDER_TREAD = 0.15;

export interface StairStep {
  /** Tread outline in the local frame, as [x, z] points (counter-clockwise from above). */
  outline: Array<[number, number]>;
  /** Height of the tread's top above the stair's floor. */
  top: number;
}

type StairItem = Pick<FurnitureItem, 'width' | 'depth' | 'stairsShape' | 'stairsLeadIn'>;

export function isStairsShape(value: unknown): value is StairsShape {
  return STAIRS_SHAPES.includes(value as StairsShape);
}

export function isStairsLeadIn(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_STAIRS_LEAD_IN;
}

/** Steps on the up and return flights of a winder, lead-in applied. */
export function winderFlights(leadIn = 0): { up: number; back: number } {
  const straight = STAIR_STEP_COUNT - WINDER_TREADS;
  const extra = Math.max(0, Math.min(MAX_STAIRS_LEAD_IN, Math.round(leadIn)));
  const up = Math.min(straight - 1, Math.floor(straight / 2) + extra);
  return { up, back: straight - up };
}

const rect = (x0: number, x1: number, z0: number, z1: number): Array<[number, number]> => [
  [x0, z0],
  [x1, z0],
  [x1, z1],
  [x0, z1],
];

export interface WinderLayout {
  up: number;
  back: number;
  /** Radius of the fan: its depth along z, at most the half-width. */
  fan: number;
  /** z of the newel, where the flights end and the fan starts. */
  fanZ: number;
  /** Going of each flight tread. */
  going: number;
}

/**
 * How a winder fits its footprint, or null when it lays out straight: not a
 * winder, or too shallow for even the shortest fan and flight (#278). The fan
 * turns about the newel at the middle of the width, where the flights end; it
 * fills the last half-width of the depth, or less when the depth would leave
 * the up flight shorter than MIN_WINDER_TREAD a tread. Every consumer of the
 * layout — treads and stairwell alike — reads the same answer here.
 */
export function winderLayout(item: StairItem): WinderLayout | null {
  if (item.stairsShape !== 'winder') return null;
  const { up, back } = winderFlights(item.stairsLeadIn);
  const hw = item.width / 2;
  const hd = item.depth / 2;
  // What the depth leaves for the fan once every up-flight tread has its
  // shortest going. (Negated comparison so a NaN dim also lays out straight.)
  const room = item.depth - up * MIN_WINDER_TREAD;
  if (!(room >= MIN_WINDER_TREAD)) return null;
  const fan = Math.min(hw, room);
  const fanZ = hd - fan;
  return { up, back, fan, fanZ, going: (fanZ + hd) / up };
}

/** A quarter turn ('l-landing') or a half turn ('u-landing') on a flat landing (#1180). */
export type LandingShape = 'l-landing' | 'u-landing';

export function isLandingShape(shape: StairsShape | undefined): shape is LandingShape {
  return shape === 'l-landing' || shape === 'u-landing';
}

/** Which way a turning flight turns, as a climber sees it: toward local +x (left) unless mirrored. */
export type StairTurn = 'left' | 'right';

export function stairTurn(item: Pick<FurnitureItem, 'mirrored'>): StairTurn {
  return item.mirrored ? 'right' : 'left';
}

/** Bounds of a rectangle in the stair's local frame. */
export interface LocalBox {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface LandingLayout {
  shape: LandingShape;
  /** Clear width of each flight. */
  flight: number;
  /** Treads below the landing, and above it. The landing is the tread between: one rise like the rest. */
  up: number;
  back: number;
  /** Going of each tread below the landing, and above it. */
  going: number;
  goingBack: number;
  /** The landing's rectangle. */
  landing: LocalBox;
}

/** Treads on the two flights of a landing stair: every rise but the landing's. */
const LANDING_FLIGHT_TREADS = STAIR_STEP_COUNT - 1;

/**
 * How an L or U stair fits its footprint, or null when it lays out straight:
 * another shape, or a box too small for the landing and every tread's
 * shortest going (`MIN_WINDER_TREAD`, as a winder, #278). Every consumer —
 * treads, stairwell, plan, walker — reads the same answer here.
 *
 * An L's flights are half the box's shorter side wide; the landing is the
 * square in the far −x corner and the treads are split between the two
 * runs by their lengths, at least one each. A U's flights are each half the
 * width (a winder's halves); the landing spans the far end, as deep as a
 * flight is wide (a box too short for that lays out straight), and the
 * return flight keeps the up flight's going, so it ends short of the foot.
 */
export function landingLayout(item: StairItem): LandingLayout | null {
  const shape = item.stairsShape;
  if (shape !== 'l-landing' && shape !== 'u-landing') return null;
  const hw = item.width / 2;
  const hd = item.depth / 2;
  if (shape === 'u-landing') {
    const up = Math.ceil(LANDING_FLIGHT_TREADS / 2);
    const back = LANDING_FLIGHT_TREADS - up;
    // The landing is as deep as a flight is wide: one shallower than its
    // flights is no landing to turn on, and the delivery check's turn
    // assumes it. (Negated comparison so a NaN dim also lays out straight.)
    const room = item.depth - up * MIN_WINDER_TREAD;
    if (!(hw > 0 && room >= hw)) return null;
    const going = (item.depth - hw) / up;
    return { shape, flight: hw, up, back, going, goingBack: going, landing: { x0: -hw, x1: hw, z0: hd - hw, z1: hd } };
  }
  const flight = Math.min(item.width, item.depth) / 2;
  const runUp = item.depth - flight;
  const runBack = item.width - flight;
  // The most treads each run holds at the shortest going: together they must hold them all.
  const fitUp = Math.floor(runUp / MIN_WINDER_TREAD + 1e-9);
  const fitBack = Math.floor(runBack / MIN_WINDER_TREAD + 1e-9);
  if (!(fitUp >= 1 && fitBack >= 1 && fitUp + fitBack >= LANDING_FLIGHT_TREADS)) return null;
  const even = Math.round((LANDING_FLIGHT_TREADS * runUp) / (runUp + runBack));
  // Both flights keep a tread: a thin box's split would otherwise empty one.
  // The range is never empty: fitUp + fitBack ≥ every tread, each fit ≥ 1.
  const up = Math.min(LANDING_FLIGHT_TREADS - 1, fitUp, Math.max(1, LANDING_FLIGHT_TREADS - fitBack, Math.min(fitUp, even)));
  const back = LANDING_FLIGHT_TREADS - up;
  return {
    shape,
    flight,
    up,
    back,
    going: runUp / up,
    goingBack: runBack / back,
    landing: { x0: -hw, x1: -hw + flight, z0: hd - flight, z1: hd },
  };
}

/**
 * Whether the flight turns (a winder, or an L or U that fits its box):
 * its walk line isn't one straight run up the middle.
 */
export function stairTurns(item: StairItem): boolean {
  return winderLayout(item) !== null || landingLayout(item) !== null;
}

/**
 * Which way the top tread climbs, as a unit [x, z] in the stair's frame
 * (before any mirror): a straight flight's head is its far end (+z), a
 * winder's or a U's return flight climbs back toward −z, and an L's top
 * flight runs along +x.
 */
export function stairHeadDirection(item: StairItem): [number, number] {
  if (winderLayout(item)) return [0, -1];
  const landing = landingLayout(item);
  if (!landing) return [0, 1];
  return landing.shape === 'l-landing' ? [1, 0] : [0, -1];
}

/**
 * Where a flight starts and ends in its own frame: the middle of the first
 * tread's foot edge (every shape starts at −z climbing +z) and the middle
 * of the top tread's head edge, with the way it climbs off (`dir`).
 */
export function stairEndsLocal(
  item: StairItem,
  rise: number
): { foot: [number, number]; head: [number, number]; dir: [number, number] } {
  const steps = stairSteps(item, rise);
  const middleOf = (points: ReadonlyArray<[number, number]>): [number, number] => [
    points.reduce((sum, [x]) => sum + x, 0) / Math.max(1, points.length),
    points.reduce((sum, [, z]) => sum + z, 0) / Math.max(1, points.length),
  ];
  const first = steps[0]!.outline;
  const low = Math.min(...first.map(([, z]) => z));
  const dir = stairHeadDirection(item);
  const last = steps[steps.length - 1]!.outline;
  const along = last.map(([x, z]) => x * dir[0] + z * dir[1]);
  const high = Math.max(...along);
  return {
    foot: middleOf(first.filter(([, z]) => Math.abs(z - low) < 1e-9)),
    head: middleOf(last.filter((_, i) => Math.abs(along[i]! - high) < 1e-9)),
    dir,
  };
}

/** The clear width of a flight: the whole width of a straight one, a winder's or a U's half, an L's arm. */
export function stairFlightWidth(item: StairItem): number {
  const landing = landingLayout(item);
  if (landing) return landing.flight;
  return winderLayout(item) ? item.width / 2 : item.width;
}

/** The going of the first flight's treads: what its pitch is measured on. */
export function stairGoing(item: StairItem): number {
  const winder = winderLayout(item);
  if (winder) return winder.going;
  const landing = landingLayout(item);
  if (landing) return landing.going;
  return item.depth / STAIR_STEP_COUNT;
}

/** Every tread of a stair of the given rise, in climbing order. */
export function stairSteps(item: StairItem, rise: number): StairStep[] {
  const hw = item.width / 2;
  const hd = item.depth / 2;
  const stepRise = rise / STAIR_STEP_COUNT;
  const top = (i: number) => stepRise * (i + 1);

  const landing = landingLayout(item);
  if (landing) return landingSteps(landing, hw, hd, top);
  const layout = winderLayout(item);
  if (!layout) {
    const going = item.depth / STAIR_STEP_COUNT;
    return Array.from({ length: STAIR_STEP_COUNT }, (_, i) => ({
      outline: rect(-hw, hw, -hd + i * going, -hd + (i + 1) * going),
      top: top(i),
    }));
  }

  const { up, back, fanZ, going } = layout;
  const steps: StairStep[] = [];
  for (let i = 0; i < up; i++) {
    steps.push({ outline: rect(-hw, 0, -hd + i * going, -hd + (i + 1) * going), top: top(steps.length) });
  }
  const sector = Math.PI / WINDER_TREADS;
  for (let k = 0; k < WINDER_TREADS; k++) {
    // From pointing −x (π) round through +z (π/2) to +x (0).
    const a0 = Math.PI - k * sector;
    const a1 = a0 - sector;
    steps.push({ outline: fanWedge(a0, a1, hw, fanZ, hd), top: top(steps.length) });
  }
  for (let j = 0; j < back; j++) {
    steps.push({ outline: rect(0, hw, fanZ - (j + 1) * going, fanZ - j * going), top: top(steps.length) });
  }
  return steps;
}

/** The treads of an L or U (#1180): up flight, the landing, then the flight past it. */
function landingSteps(layout: LandingLayout, hw: number, hd: number, top: (i: number) => number): StairStep[] {
  const { up, back, going, goingBack, flight, landing } = layout;
  const lShape = layout.shape === 'l-landing';
  const outlines: Array<Array<[number, number]>> = [];
  const upX1 = lShape ? -hw + flight : 0;
  for (let i = 0; i < up; i++) outlines.push(rect(-hw, upX1, -hd + i * going, -hd + (i + 1) * going));
  outlines.push(rect(landing.x0, landing.x1, landing.z0, landing.z1));
  for (let j = 0; j < back; j++) {
    outlines.push(
      lShape
        ? // On along +x across the far end, from the landing's side.
          rect(landing.x1 + j * goingBack, landing.x1 + (j + 1) * goingBack, landing.z0, landing.z1)
        : // Back toward −z down the +x half, from the landing's near edge.
          rect(0, hw, landing.z0 - (j + 1) * goingBack, landing.z0 - j * goingBack)
    );
  }
  return outlines.map((outline, i) => ({ outline, top: top(i) }));
}

/**
 * One winder: the wedge between two rays from the newel (0, fanZ), clipped to
 * the fan's rectangle x ∈ [−hw, hw], z ∈ [fanZ, hd]. Picks up the far corner
 * when the wedge spans it.
 */
function fanWedge(a0: number, a1: number, hw: number, fanZ: number, hd: number): Array<[number, number]> {
  const hit = (a: number): [number, number] => {
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    // Distance to the side (x = ±hw) and to the end (z = hd).
    const toSide = Math.abs(dx) > 1e-9 ? hw / Math.abs(dx) : Infinity;
    const toEnd = dz > 1e-9 ? (hd - fanZ) / dz : Infinity;
    const t = Math.min(toSide, toEnd);
    return [dx * t, fanZ + dz * t];
  };
  const points: Array<[number, number]> = [[0, fanZ], hit(a0)];
  // Corner angles, measured from the newel.
  for (const corner of [[-hw, hd], [hw, hd]] as const) {
    const angle = Math.atan2(corner[1] - fanZ, corner[0]);
    if (angle < a0 - 1e-9 && angle > a1 + 1e-9) points.push([corner[0], corner[1]]);
  }
  points.push(hit(a1));
  return points;
}

export interface StairwellRect {
  /** Centre offset in the stair's local frame. */
  centerX: number;
  centerZ: number;
  width: number;
  depth: number;
}

const localRect = (x0: number, x1: number, z0: number, z1: number): StairwellRect => ({
  centerX: (x0 + x1) / 2,
  centerZ: (z0 + z1) / 2,
  width: x1 - x0,
  depth: z1 - z0,
});

/**
 * The part of the floor above that has to go, as one or two rectangles in
 * the stair's local frame (#205, #572): over every tread that comes within
 * the headroom of the ceiling, with a small margin all round — past the
 * head of the flight too, where it clears the top step's nosing and the
 * stringers; the walker steps across it on the top tread's nosing
 * (`stairTopNosing`). Empty when no tread
 * needs it (a very short flight under a tall storey). `ceiling` is the
 * height of the floor above, the storey's — not the stair's own rise, or a
 * shortened stair would cut a bigger hole (#366).
 *
 * A straight flight's hole is one rectangle. A winder's is the return
 * flight from its top, plus the fan, plus the top of the up flight when it
 * reaches that far: one leg per half of the width, an L, so the floor stays
 * over the foot of the up flight. The legs are axis-aligned in the stair's
 * frame, so when the cut starts part-way round the fan the hole takes the
 * whole quarter of the fan that winder lies in — the hole, the furniture
 * keep-out and the walker's floor are all these same rectangles (#572).
 */
export function stairwellParts(item: StairItem, rise: number, ceiling = rise): StairwellRect[] {
  const steps = stairSteps(item, rise);
  const first = steps.findIndex((step) => step.top > ceiling - STAIR_HEADROOM);
  if (first < 0) return [];
  const m = HOLE_MARGIN;
  const zsOf = (i: number) => steps[i]!.outline.map(([, z]) => z);
  const landing = landingLayout(item);
  if (landing) return landingStairwellParts(item, landing, steps, first);
  const layout = winderLayout(item);
  if (!layout) {
    const hw = item.width / 2;
    return [localRect(-hw - m, hw + m, Math.min(...zsOf(first)) - m, item.depth / 2 + m)];
  }
  const hw = item.width / 2;
  const hd = item.depth / 2;
  const { up, fanZ } = layout;
  // The return flight climbs toward −z: its top is its foot on the plan.
  const returnTop = Math.min(...zsOf(steps.length - 1)) - m;
  if (first >= up + WINDER_TREADS) {
    // Only part of the return flight: a strip on the +x half.
    return [localRect(-m, hw + m, returnTop, Math.max(...zsOf(first)) + m)];
  }
  if (first >= up + WINDER_TREADS / 2) {
    // From a winder in the fan's +x quarter: that quarter and the return flight.
    return [localRect(-m, hw + m, returnTop, hd + m)];
  }
  // From part-way up the up flight (or the fan's −x quarter) round to the top.
  const upFrom = first < up ? Math.min(...zsOf(first)) : fanZ;
  return [localRect(-hw - m, 0, upFrom - m, hd + m), localRect(0, hw + m, returnTop, hd + m)];
}

/**
 * The stairwell of an L or U (#1180), as `stairwellParts` gives it: the cut
 * from tread `first` round to the top, as rectangles in the stair's frame.
 * Past the landing it is a strip over the top flight; from the landing or
 * below, two legs meeting on one x line, both up to the far end — the
 * winder's L outline (`winderStairwellOutline`). A U's legs are a winder's
 * halves; an L's are its first flight with the landing, and its top flight.
 * An L cut from its landing on is the strip across the far end.
 */
function landingStairwellParts(item: StairItem, layout: LandingLayout, steps: readonly StairStep[], first: number): StairwellRect[] {
  const m = HOLE_MARGIN;
  const hw = item.width / 2;
  const hd = item.depth / 2;
  const xsOf = (i: number) => steps[i]!.outline.map(([x]) => x);
  const zsOf = (i: number) => steps[i]!.outline.map(([, z]) => z);
  const { landing, up } = layout;
  if (layout.shape === 'l-landing') {
    if (first > up) return [localRect(Math.min(...xsOf(first)) - m, hw + m, landing.z0 - m, hd + m)];
    if (first === up) return [localRect(-hw - m, hw + m, landing.z0 - m, hd + m)];
    const split = landing.x1 + m;
    return [
      localRect(-hw - m, split, Math.min(...zsOf(first)) - m, hd + m),
      localRect(split, hw + m, landing.z0 - m, hd + m),
    ];
  }
  // The return flight climbs toward −z: its top is its foot on the plan.
  const returnTop = Math.min(...zsOf(steps.length - 1)) - m;
  if (first > up) return [localRect(-m, hw + m, returnTop, Math.max(...zsOf(first)) + m)];
  return [localRect(-hw - m, 0, Math.min(...zsOf(first)) - m, hd + m), localRect(0, hw + m, returnTop, hd + m)];
}

/**
 * The top tread's outline carried on over the stairwell's margin past the
 * head of the flight (#572): the strip of hole between the top step and
 * the floor above, which a walker crosses at the landing's height. The
 * head is the edge the top tread climbs toward (`stairHeadDirection`).
 */
export function stairTopNosing(item: StairItem, rise: number): Array<[number, number]> {
  const steps = stairSteps(item, rise);
  const outline = steps[steps.length - 1]!.outline;
  const [dx, dz] = stairHeadDirection(item);
  const along = outline.map(([x, z]) => x * dx + z * dz);
  const head = Math.max(...along);
  return outline.map(([x, z], i): [number, number] =>
    Math.abs(along[i]! - head) < 1e-9 ? [x + dx * HOLE_MARGIN, z + dz * HOLE_MARGIN] : [x, z]
  );
}

/**
 * The head edge of the top nosing in the stair's frame, where a walker
 * steps off onto the floor above, its ends in order of x, then z; null for
 * a degenerate tread.
 */
export function stairHeadEdge(item: StairItem, rise: number): [[number, number], [number, number]] | null {
  const nosing = stairTopNosing(item, rise);
  const [dx, dz] = stairHeadDirection(item);
  const along = nosing.map(([x, z]) => x * dx + z * dz);
  const head = Math.max(...along);
  const edge = nosing.filter((_, i) => Math.abs(along[i]! - head) < 1e-6);
  if (edge.length < 2) return null;
  const sorted = [...edge].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return [sorted[0]!, sorted[sorted.length - 1]!];
}

const rectBounds = (part: StairwellRect) => ({
  x0: part.centerX - part.width / 2,
  x1: part.centerX + part.width / 2,
  z0: part.centerZ - part.depth / 2,
  z1: part.centerZ + part.depth / 2,
});

/** What a stair has over it (#631). */
export interface StairHeadroom {
  /** Indices into `stairSteps` of the treads under the stairwell, in climbing order. */
  underHole: number[];
  /** The least clear height (m) on the flight, from the floor at its foot to its top tread. */
  clearance: number;
}

/**
 * The headroom of a stair with a floor above it (#631). A tread lies under
 * the hole when its centre is inside `stairwellParts`, so a winder's whole
 * cut quarter counts, as it does in the slab. A tread under the hole clears
 * the ceiling of the storey above (`ceiling + ceilingAbove`), any other the
 * floor above (`ceiling`), and the foot of the flight is under the slab
 * whatever the treads do, which is what catches a storey too short to stand
 * in: its hole starts at the first tread.
 */
export function stairHeadroom(item: StairItem, rise: number, ceiling: number, ceilingAbove: number): StairHeadroom {
  const parts = stairwellParts(item, rise, ceiling).map(rectBounds);
  const underHole: number[] = [];
  let clearance = ceiling;
  stairSteps(item, rise).forEach((step, index) => {
    const n = step.outline.length;
    const cx = step.outline.reduce((sum, [x]) => sum + x / n, 0);
    const cz = step.outline.reduce((sum, [, z]) => sum + z / n, 0);
    const cut = parts.some((p) => cx >= p.x0 && cx <= p.x1 && cz >= p.z0 && cz <= p.z1);
    if (cut) underHole.push(index);
    clearance = Math.min(clearance, (cut ? ceiling + ceilingAbove : ceiling) - step.top);
  });
  return { underHole, clearance };
}

/**
 * `stairHeadroom` on storey `floorIndex`, or null on the top storey: no floor
 * above, no hole. Under the top storey the flight clears that storey's
 * ceiling only when it has one: a flat roof. A pitched roof rises from the
 * top of the walls, so a loft's knee wall is no limit, and with no roof
 * nothing is overhead.
 */
export function floorStairHeadroom(
  item: StairItem & { height: number },
  layout: Pick<RoomLayout, 'floors' | 'roof'>,
  floorIndex: number
): StairHeadroom | null {
  const floor = layout.floors[floorIndex];
  const floorAbove = layout.floors[floorIndex + 1];
  if (!floor || !floorAbove) return null;
  const ceilinged = floorIndex + 2 < layout.floors.length || layout.roof?.style === 'flat';
  return stairHeadroom(item, stairRise(item, floor), storeyHeight(floor), ceilinged ? storeyHeight(floorAbove) : Infinity);
}

/** A flight on the top storey has no floor to reach; the controls say so (#654). */
export function stairGoesNowhere(layout: Pick<RoomLayout, 'floors'>, floorIndex: number): boolean {
  return floorIndex === layout.floors.length - 1;
}

/** Whether a flight's clearance falls short, as shown: to the centimetre, so float noise can't warn "2 m". */
export function isHeadroomShort(clearance: number): boolean {
  return Math.round(clearance * 100) / 100 < STAIR_HEADROOM;
}

/**
 * The stairwell as one local rectangle around `stairwellParts`, or null when
 * no tread needs headroom.
 */
export function stairwellRect(item: StairItem, rise: number, ceiling = rise): StairwellRect | null {
  const parts = stairwellParts(item, rise, ceiling).map(rectBounds);
  if (parts.length === 0) return null;
  const x0 = Math.min(...parts.map((p) => p.x0));
  const x1 = Math.max(...parts.map((p) => p.x1));
  const z0 = Math.min(...parts.map((p) => p.z0));
  const z1 = Math.max(...parts.map((p) => p.z1));
  return localRect(x0, x1, z0, z1);
}

/**
 * The winder's stairwell as an outline in the stair's local frame (#205):
 * the outline of `stairwellParts` — an L (or a notched rectangle), never
 * the box around it, or a strip on the return side.
 * Null for a straight flight (its hole is a plain rectangle) — including a
 * winder too shallow to turn, which stairSteps lays out straight (#278) —
 * or when no tread needs it. An L or U stair (#1180) has the same outline:
 * its two legs meet on one x line and both reach the far end.
 */
export function winderStairwellOutline(
  item: StairItem,
  rise: number,
  ceiling = rise
): Array<[number, number]> | null {
  if (!stairTurns(item)) return null;
  const parts = stairwellParts(item, rise, ceiling).map(rectBounds);
  const [a, b] = parts;
  if (!a) return null;
  if (!b) return rect(a.x0, a.x1, a.z0, a.z1);
  // The up leg (−x) and the return leg (+x) meet at x = 0, both up to the far end.
  return [
    [a.x0, a.z0],
    [a.x1, a.z0],
    [b.x0, b.z0],
    [b.x1, b.z0],
    [b.x1, b.z1],
    [a.x0, a.z1],
  ];
}

type PlacedStair = StairItem & Pick<FurnitureItem, 'rotation' | 'mirrored'> & { position: { x: number; z: number } };

/**
 * Stair-local → world [x, z]. A mirrored stair flips its local x (the
 * winder's return-flight side) before the rotation, as its mesh does
 * (`group.scale.x = −1` under `rotation.y`); the rotation is Three's rotateY,
 * which canvas-2d/render.ts reproduces with `ctx.rotate(−rotation)`.
 */
export function stairToWorld(
  item: Pick<FurnitureItem, 'rotation' | 'mirrored'>,
  position: { x: number; z: number }
): (x: number, z: number) => [number, number] {
  const rotation = item.rotation ?? 0;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  const { x: px, z: pz } = position;
  return (x, z) => {
    const lx = item.mirrored ? -x : x;
    return [px + lx * cos + z * sin, pz - lx * sin + z * cos];
  };
}

/** A hole in a floor plane where stairs connect floors. */
export interface FloorOpening {
  id: string;
  /** Centre X in room-local coords. */
  centerX: number;
  /** Centre Z in room-local coords. */
  centerZ: number;
  /**
   * Width of the opening along the opening's own local X axis (before
   * `rotation`). This is the stairs' true footprint width, not an
   * axis-aligned bounding box.
   */
  width: number;
  /** Depth of the opening along the opening's own local Z axis (before `rotation`). */
  depth: number;
  /**
   * Rotation of the opening about its centre (radians, Y axis), matching the
   * stairs' rotation. The floor builder cuts a rotated rectangle so a 45°
   * staircase doesn't leave triangular floor gaps at the corners of an
   * inflated axis-aligned hole.
   */
  rotation: number;
  /**
   * A non-rectangular hole (a winder's L, #205), as world [x, z] points. When
   * present the floor builder cuts this outline; the fields above are its
   * bounding box in the stair's frame.
   */
  outline?: Array<[number, number]>;
  /**
   * A hole of more than one rectangle (a winder's L, #572): each leg's
   * centre in world coords and its size in the stair's frame, turned by
   * `rotation` like the opening. The furniture keep-out is these legs.
   */
  parts?: Array<{ centerX: number; centerZ: number; width: number; depth: number }>;
}

/**
 * Compute stairwell openings for a given floor by looking at stairs placed
 * on the floor below. If floor N has stairs at position (x, z), floor N+1
 * should have a rectangular hole at that position. Pure: the 3D floor
 * builder cuts these, and the 2D plan and exporters draw them (#290).
 */
export function computeFloorOpenings(floorBelow: Pick<FloorLayout, 'items' | 'height'> | undefined): readonly FloorOpening[] {
  if (!floorBelow) return [];
  const openings: FloorOpening[] = [];
  for (const item of floorBelow.items) {
    if (item.type !== 'stairs' || !item.position) continue;
    // Cut only where the treads come within 2 m headroom of this floor
    // (#205) — not the stair's whole footprint — using the same step layout
    // the builder draws, so straight and winder stairs both get the right
    // hole. The rectangle keeps the stairs' rotation so the floor builder
    // cuts it rotated (no over-inflated AABB); it clamps holes into the floor
    // outline with its epsilon inset (#146).
    const rise = stairRise(item, floorBelow);
    const ceiling = storeyHeight(floorBelow);
    const rect = stairwellRect(item, rise, ceiling);
    if (!rect) continue;
    const toWorld = stairToWorld(item, item.position);
    const [centerX, centerZ] = toWorld(rect.centerX, rect.centerZ);
    const outline = winderStairwellOutline(item, rise, ceiling);
    const parts = stairwellParts(item, rise, ceiling);
    openings.push({
      id: item.id,
      centerX,
      centerZ,
      width: rect.width,
      depth: rect.depth,
      rotation: item.rotation ?? 0,
      ...(outline ? { outline: outline.map(([x, z]) => toWorld(x, z)) } : {}),
      ...(parts.length > 1
        ? {
            parts: parts.map((part) => {
              const [x, z] = toWorld(part.centerX, part.centerZ);
              return { centerX: x, centerZ: z, width: part.width, depth: part.depth };
            }),
          }
        : {}),
    });
  }
  return openings;
}

/**
 * The opening as a closed outline in world [x, z] — the winder's L as given,
 * or the rotated rectangle's four corners — for the 2D plan and exporters
 * to draw as a void on the floor above (#290). The rectangle is rotated
 * about its own centre, which `stairToWorld` already placed, so no mirror
 * applies here.
 */
export function floorOpeningOutline(opening: FloorOpening): Array<[number, number]> {
  if (opening.outline) return opening.outline;
  const cos = Math.cos(opening.rotation);
  const sin = Math.sin(opening.rotation);
  const hw = opening.width / 2;
  const hd = opening.depth / 2;
  const corners: ReadonlyArray<readonly [number, number]> = [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ];
  return corners.map(([x, z]) => [opening.centerX + x * cos + z * sin, opening.centerZ - x * sin + z * cos]);
}

/** The plan symbol of a stair: its treads and the arrow that climbs them (#290). */
export interface StairPlanSymbol {
  /** Every tread's outline in world [x, z], in climbing order. */
  treads: Array<Array<[number, number]>>;
  /**
   * The walk line through the tread centres, foot first: a straight flight's
   * centreline, or the path up, round the fan and back down a winder.
   */
  walkLine: Array<[number, number]>;
}

/**
 * What a plan draws for a stair, in world metres: the tread outlines from
 * the same layout the mesh is built from, and the walk line the up-arrow
 * follows — so rotation and mirroring read the same in 2D as in 3D (#290).
 * The rise only sets the treads' heights, which a plan never shows.
 */
export function stairPlanSymbol(item: PlacedStair): StairPlanSymbol {
  const toWorld = stairToWorld(item, item.position);
  const steps = stairSteps(item, 1);
  const treads = steps.map((step) => step.outline.map(([x, z]) => toWorld(x, z)));
  const walkLine = steps.map((step) => {
    const n = step.outline.length;
    const [cx, cz] = step.outline.reduce(([sx, sz], [x, z]) => [sx + x / n, sz + z / n], [0, 0]);
    return toWorld(cx, cz);
  });
  return { treads, walkLine };
}

/**
 * The tread lines of a stair symbol as unique world segments: every tread
 * outline's edges with the ones two treads share drawn once. Duplicates are
 * matched on rounded endpoints in either direction.
 */
export function stairTreadLines(
  treads: ReadonlyArray<ReadonlyArray<readonly [number, number]>>
): Array<[[number, number], [number, number]]> {
  const seen = new Set<string>();
  const lines: Array<[[number, number], [number, number]]> = [];
  const key = ([x, z]: readonly [number, number]) => `${x.toFixed(5)},${z.toFixed(5)}`;
  for (const outline of treads) {
    for (let i = 0; i < outline.length; i++) {
      const a = outline[i]!;
      const b = outline[(i + 1) % outline.length]!;
      const ka = key(a);
      const kb = key(b);
      if (ka === kb) continue;
      const id = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      if (seen.has(id)) continue;
      seen.add(id);
      lines.push([[a[0], a[1]], [b[0], b[1]]]);
    }
  }
  return lines;
}
