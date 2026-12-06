import { footprintOutline } from './footprint';
import { ROOF_EAVE_OVERHANG, lRoofWings, roofShapeOf, type LRoofBuilding, type RoofShapeInput, type RoofWing } from './roof-shape';
import type { Vec2, WallId } from './types';

/**
 * The faces of a gable or hipped roof over an L-shaped house (#785), as
 * plain polygons for `three/roof.ts`, the tests and anything else that needs
 * the roof's shape. Pure.
 *
 * Every piece of the roof is a convex solid given by its bounding planes: a
 * gable wing is its triangular body between the gable walls plus the two
 * halves of each verge past them, a hipped wing is one solid. The roof is the
 * union of those solids, so every face is a solid's face less the parts that
 * lie inside another solid. That cuts the valleys exactly where the slopes
 * meet and leaves the body closed: no gap at a valley, no face inside it.
 *
 * Coordinates are world x and z, with y measured from the roof's base (the
 * top of the walls).
 */

/** What a face is made of: shingles, the painted soffit, the bargeboard, or a gable end in that side's wall finish. */
export type LRoofSlot = 'shingle' | 'soffit' | 'barge' | WallId;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** One planar, convex face of the roof, wound counter-clockwise seen from outside. */
export interface LRoofFace {
  slot: LRoofSlot;
  /** Outward unit normal. */
  normal: Vec3;
  points: Vec3[];
}

/** A fascia board's centre line along an eave, at the roof's base. */
export interface FasciaRun {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  /**
   * Where an end of the board meets another wing's verge (a gable's side
   * wing running into the main gable, #1143): the verge's slope, rising away
   * from that end. The board is mitred there to the verge's top, so the two
   * trims meet in one line instead of the board's end standing beside it.
   */
  mitre1?: number;
  mitre2?: number;
}

/** How deep a gable's verge is, measured plumb (the rectangle's, `three/roof.ts`). */
export const L_ROOF_VERGE_THICKNESS = 0.12;
/** A fascia board's depth across the eave; boards meeting at a corner are trimmed by half of it. */
export const L_ROOF_FASCIA_DEPTH = 0.14;

const PLANE_EPS = 1e-7;
const AREA_EPS = 1e-8;

interface Plane {
  /** Unit normal; the solid is n·p ≤ d. */
  n: Vec3;
  d: number;
  slot: LRoofSlot;
}

type Solid = Plane[];

const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const cross = (a: Vec3, b: Vec3): Vec3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const scale = (a: Vec3, s: number): Vec3 => ({ x: a.x * s, y: a.y * s, z: a.z * s });
const add = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });

/** A plane written in a wing's frame: `u` along its ridge, `v` across it. */
function wingPlane(axis: RoofWing['axis'], nu: number, ny: number, nv: number, d: number, slot: LRoofSlot): Plane {
  const length = Math.hypot(nu, ny, nv);
  const n = axis === 'x' ? { x: nu, y: ny, z: nv } : { x: nv, y: ny, z: nu };
  return { n: scale(n, 1 / length), d: d / length, slot };
}

/**
 * The convex solids of one wing. A gable: the body between its walls, whose
 * ends are gable ends (an inner end lies inside the main wing), and on each
 * gable end the two halves of the verge, as thick as the rectangle's.
 */
function wingSolids(wing: RoofWing, hip: boolean, hipAlong: [number, number], main: RoofWing): Solid[] {
  const { axis, ridgeAt: vc, halfSpan: s, slope: k } = wing;
  const left = (slot: LRoofSlot) => wingPlane(axis, 0, 1, -k, k * (s - vc), slot);
  const right = (slot: LRoofSlot) => wingPlane(axis, 0, 1, k, k * (vc + s), slot);
  const floor = wingPlane(axis, 0, -1, 0, 0, 'soffit');
  if (hip) {
    const [u0, u1] = hipAlong;
    return [
      [
        left('shingle'),
        right('shingle'),
        wingPlane(axis, -k, 1, 0, -k * u0, 'shingle'),
        wingPlane(axis, k, 1, 0, k * u1, 'shingle'),
        floor,
      ],
    ];
  }
  const [u0, u1] = wing.along;
  const [lowEnd, highEnd] = wing.gableEnds;
  const body = (from: number, to: number, across?: [number, number]): Solid => [
    left('shingle'),
    right('shingle'),
    floor,
    wingPlane(axis, -1, 0, 0, -from, from === u0 ? (lowEnd ?? 'barge') : 'barge'),
    wingPlane(axis, 1, 0, 0, to, to === u1 ? (highEnd ?? 'barge') : 'barge'),
    ...(across ? [wingPlane(axis, 0, 0, -1, -across[0], 'barge'), wingPlane(axis, 0, 0, 1, across[1], 'barge')] : []),
  ];
  const solids: Solid[] = [];
  if (wing.under) {
    // A side wing: its full body between the main gable walls, and past
    // them only its eave strips above the main wing's slope, which there is
    // just a verge. They run from the valley out, so the side wing's slope
    // meets the verge along the valley line with no step at the gable
    // (#1143), and nothing of them hangs below the verge in front of it.
    const { across } = wing.under;
    const km = main.slope;
    // Above the main slope on the side wing's half: that slope's plane, reversed.
    const above =
      wing.along[1] > main.ridgeAt + 1e-9
        ? wingPlane(main.axis, 0, -1, -km, -km * (main.ridgeAt + main.halfSpan), 'soffit')
        : wingPlane(main.axis, 0, -1, km, km * (main.ridgeAt - main.halfSpan), 'soffit');
    solids.push(body(u0, u1, across));
    if (vc - s < across[0]) solids.push([...body(u0, u1, [vc - s, across[0]]), above]);
    if (vc + s > across[1]) solids.push([...body(u0, u1, [across[1], vc + s]), above]);
  } else {
    solids.push(body(u0, u1));
  }
  const t = L_ROOF_VERGE_THICKNESS;
  const o = ROOF_EAVE_OVERHANG;
  // The verge's outer end is the bargeboard; its inner end lies against the body.
  const verge = (from: number, to: number): Solid[] => {
    const ends = [wingPlane(axis, -1, 0, 0, -from, 'barge'), wingPlane(axis, 1, 0, 0, to, 'barge')];
    return [
      // The half on the low-v side of the ridge, then the other.
      [left('shingle'), wingPlane(axis, 0, -1, k, t + k * (vc - s), 'soffit'), floor, wingPlane(axis, 0, 0, 1, vc, 'barge'), ...ends],
      [right('shingle'), wingPlane(axis, 0, -1, -k, t - k * (vc + s), 'soffit'), floor, wingPlane(axis, 0, 0, -1, -vc, 'barge'), ...ends],
    ];
  };
  if (lowEnd) solids.push(...verge(u0 - o, u0));
  if (highEnd) solids.push(...verge(u1, u1 + o));
  return solids;
}

/** Keep the part of a convex polygon with n·p ≤ d (Sutherland–Hodgman). */
function clip(points: readonly Vec3[], n: Vec3, d: number): Vec3[] {
  const out: Vec3[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    const da = dot(n, a) - d;
    const db = dot(n, b) - d;
    if (da <= 1e-12) out.push(a);
    if ((da < -1e-12 && db > 1e-12) || (da > 1e-12 && db < -1e-12)) out.push(add(a, scale(sub(b, a), da / (da - db))));
  }
  return out;
}

function polygonArea(points: readonly Vec3[]): number {
  let total: Vec3 = { x: 0, y: 0, z: 0 };
  for (let i = 1; i + 1 < points.length; i++) total = add(total, cross(sub(points[i]!, points[0]!), sub(points[i + 1]!, points[0]!)));
  return Math.hypot(total.x, total.y, total.z) / 2;
}

/** A solid's faces: each plane's patch inside all the others, wound to face out. */
function solidFaces(solid: Solid): Array<{ plane: Plane; points: Vec3[] }> {
  const faces: Array<{ plane: Plane; points: Vec3[] }> = [];
  solid.forEach((plane, index) => {
    const { n, d } = plane;
    const helper = Math.abs(n.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
    const t1raw = cross(n, helper);
    const t1 = scale(t1raw, 1 / Math.hypot(t1raw.x, t1raw.y, t1raw.z));
    const t2 = cross(n, t1);
    const c = scale(n, d);
    const r = 1000;
    let points: Vec3[] = [
      add(c, add(scale(t1, -r), scale(t2, -r))),
      add(c, add(scale(t1, r), scale(t2, -r))),
      add(c, add(scale(t1, r), scale(t2, r))),
      add(c, add(scale(t1, -r), scale(t2, r))),
    ];
    solid.forEach((other, at) => {
      if (at !== index && points.length > 0) points = clip(points, other.n, other.d);
    });
    if (points.length >= 3 && polygonArea(points) > AREA_EPS) faces.push({ plane, points });
  });
  return faces;
}

/**
 * The parts of a face outside a solid. A face lying in one of the solid's
 * planes is a shared boundary: facing the other way it is inside (two solids
 * touching), facing the same way it is kept by the earlier solid only
 * (`earlier`), so a coplanar overlap is drawn once.
 */
function outside(points: Vec3[], face: Plane, solid: Solid, earlier: boolean): Vec3[][] {
  const kept: Vec3[][] = [];
  let rest = points;
  for (const plane of solid) {
    const same = dot(face.n, plane.n);
    if (Math.abs(same) > 1 - 1e-9 && Math.abs(face.d - Math.sign(same) * plane.d) < PLANE_EPS) {
      if (same > 0 && earlier) {
        kept.push(rest);
        return kept;
      }
      continue;
    }
    const out = clip(rest, scale(plane.n, -1), -plane.d);
    if (out.length >= 3 && polygonArea(out) > AREA_EPS) kept.push(out);
    rest = clip(rest, plane.n, plane.d);
    if (rest.length < 3 || polygonArea(rest) <= AREA_EPS) return kept;
  }
  return kept;
}

/** The solids of the roof over an L, main wing first, or null for a rectangle or a roof that isn't pitched. */
function lRoofSolids(roof: RoofShapeInput, building: LRoofBuilding): Solid[] | null {
  const wings = lRoofWings(roof, building);
  const main = wings?.[0];
  if (!wings || !main) return null;
  const hip = roofShapeOf(roof).style === 'hipped';
  const o = ROOF_EAVE_OVERHANG;
  return wings.flatMap((wing) => wingSolids(wing, hip, [wing.along[0] - o, wing.along[1] + o], main));
}

/** Every face of the roof over an L (see the module note), or null when there is none to build. */
export function lRoofFaces(roof: RoofShapeInput, building: LRoofBuilding): LRoofFace[] | null {
  const solids = lRoofSolids(roof, building);
  if (!solids) return null;
  const faces: LRoofFace[] = [];
  solids.forEach((solid, index) => {
    for (const face of solidFaces(solid)) {
      let pieces = [face.points];
      solids.forEach((other, at) => {
        if (at === index) return;
        pieces = pieces.flatMap((piece) => outside(piece, face.plane, other, at > index));
      });
      for (const points of pieces) faces.push({ slot: face.plane.slot, normal: face.plane.n, points });
    }
  });
  return faces;
}

/**
 * The fascia boards along the eaves of the roof over an L. A hipped roof has
 * one along every edge of its outline; a gable along each wing's two eaves,
 * less where another wing covers them. Where two boards meet at a corner the
 * one along x runs on by half a board and the one along z stops short by as
 * much, so they meet without overlapping.
 */
export function lRoofFascia(roof: RoofShapeInput, building: LRoofBuilding): FasciaRun[] {
  const wings = lRoofWings(roof, building);
  if (!wings) return [];
  const hip = roofShapeOf(roof).style === 'hipped';
  const o = ROOF_EAVE_OVERHANG;
  const runs: FasciaRun[] = [];
  if (hip) {
    const outline = footprintOutline(building, o);
    outline.forEach((a, i) => {
      const b = outline[(i + 1) % outline.length]!;
      runs.push(ordered(a, b));
    });
  } else {
    // Each wing's eave rectangle, out to its verges.
    const rects = wings.map((wing) => {
      const from = wing.gableEnds[0] ? wing.along[0] - o : wing.along[0];
      const to = wing.gableEnds[1] ? wing.along[1] + o : wing.along[1];
      return { wing, from, to };
    });
    const box = ({ wing, from, to }: (typeof rects)[number]) =>
      wing.axis === 'x'
        ? { x0: from, x1: to, z0: wing.ridgeAt - wing.halfSpan, z1: wing.ridgeAt + wing.halfSpan }
        : { x0: wing.ridgeAt - wing.halfSpan, x1: wing.ridgeAt + wing.halfSpan, z0: from, z1: to };
    rects.forEach((rect, index) => {
      const others = rects.filter((_, at) => at !== index).map(box);
      const otherWings = rects.filter((_, at) => at !== index).map((other) => other.wing);
      for (const sign of [-1, 1]) {
        const v = rect.wing.ridgeAt + sign * rect.wing.halfSpan;
        // Each span's ends: the slope of the verge it is mitred to, or null for a square end.
        type Span = { a: number; b: number; ka: number | null; kb: number | null };
        let spans: Span[] = [{ a: rect.from, b: rect.to, ka: null, kb: null }];
        for (const [at, other] of others.entries()) {
          const [o0, o1, v0, v1] = rect.wing.axis === 'x' ? [other.x0, other.x1, other.z0, other.z1] : [other.z0, other.z1, other.x0, other.x1];
          // An eave on another wing's edge is under that wing's verge: covered too.
          if (v < v0 - 1e-9 || v > v1 + 1e-9) continue;
          // There the board ends against the verge's foot, mitred to its slope.
          const verge = Math.abs(v - v0) < 1e-9 || Math.abs(v - v1) < 1e-9 ? otherWings[at]!.slope : null;
          spans = spans.flatMap((span): Span[] => {
            const parts: Span[] = [];
            if (o0 > span.a) parts.push({ ...span, b: Math.min(span.b, o0), kb: o0 < span.b ? verge : span.kb });
            if (o1 < span.b) parts.push({ ...span, a: Math.max(span.a, o1), ka: o1 > span.a ? verge : span.ka });
            return parts.filter((part) => part.b - part.a > 1e-6);
          });
        }
        for (const { a, b, ka, kb } of spans) {
          const mitres = { ...(ka === null ? {} : { mitre1: ka }), ...(kb === null ? {} : { mitre2: kb }) };
          runs.push(rect.wing.axis === 'x' ? { x1: a, z1: v, x2: b, z2: v, ...mitres } : { x1: v, z1: a, x2: v, z2: b, ...mitres });
        }
      }
    });
  }
  return trimCorners(runs);
}

/** A mitred end runs this far under the verge's top, so its face never shares the verge's plane (#276). */
export const L_ROOF_MITRE_GAP = 0.002;

/**
 * How far a mitred board end reaches past its run's end, at height `y` above
 * the roof's base (negative: it stops short): the end follows the verge's top,
 * `L_ROOF_MITRE_GAP` under it, so the board's top meets the verge's slope and
 * its end face looks down into the verge, never out.
 */
export function mitreReach(y: number, slope: number): number {
  return (y + L_ROOF_MITRE_GAP) / slope;
}

function ordered(a: Vec2, b: Vec2): FasciaRun {
  return a.x < b.x || (a.x === b.x && a.z < b.z) ? { x1: a.x, z1: a.z, x2: b.x, z2: b.z } : { x1: b.x, z1: b.z, x2: a.x, z2: a.z };
}

function trimCorners(runs: FasciaRun[]): FasciaRun[] {
  const half = L_ROOF_FASCIA_DEPTH / 2;
  const meets = (x: number, z: number, self: FasciaRun) =>
    runs.some((run) => run !== self && ((near(run.x1, x) && near(run.z1, z)) || (near(run.x2, x) && near(run.z2, z))));
  return runs.map((run) => {
    const alongX = Math.abs(run.z2 - run.z1) < 1e-9;
    const step = alongX ? half : -half;
    const start = meets(run.x1, run.z1, run) ? step : 0;
    const end = meets(run.x2, run.z2, run) ? step : 0;
    return alongX
      ? { ...run, x1: run.x1 - start, x2: run.x2 + end }
      : { ...run, z1: run.z1 - start, z2: run.z2 + end };
  });
}

const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;
