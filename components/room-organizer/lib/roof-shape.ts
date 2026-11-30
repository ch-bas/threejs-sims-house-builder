import { cutoutRect } from './footprint';
import type { FootprintCutout, RoofRidge, RoofStyle, WallId } from './types';

/**
 * The shape of the house roof (#916): how high it rises and which way a
 * gable's ridge runs. One pure module that the roof builder, the dormer
 * fitting (lib/dormers.ts), the GLB export and the camera framing all read,
 * so the slope a dormer stands on is the slope that is built.
 */

/** How far the roof overhangs past the wall plane (metres). */
export const ROOF_EAVE_OVERHANG = 0.35;
/** A flat roof's slab, which is its whole rise. */
export const FLAT_ROOF_THICKNESS = 0.2;

/** The pitch multiplier's range; 1 is the roof as it always was. */
export const MIN_ROOF_PITCH = 0.5;
export const MAX_ROOF_PITCH = 1.6;
export const DEFAULT_ROOF_PITCH = 1;

/** The roof fields that set its shape; a `RoofSpec` is one. */
export interface RoofShape {
  style: RoofStyle;
  /** Multiplier on the peak height; absent is 1. */
  pitch?: number | undefined;
  /** The gable ridge's world axis; absent runs it along the longer side. */
  ridge?: RoofRidge | undefined;
}

/** A shape, or a bare style for the roof at its default pitch and ridge. */
export type RoofShapeInput = RoofStyle | RoofShape;

export function roofShapeOf(input: RoofShapeInput): RoofShape {
  return typeof input === 'string' ? { style: input } : input;
}

/** A pitch brought into range; anything not a finite number is the default. */
export function clampRoofPitch(pitch: unknown): number {
  if (typeof pitch !== 'number' || !Number.isFinite(pitch)) return DEFAULT_ROOF_PITCH;
  return Math.min(MAX_ROOF_PITCH, Math.max(MIN_ROOF_PITCH, pitch));
}

/**
 * Whether the gable ridge runs along world x. Without a choice it runs along
 * the longer side, so the slopes shed water from the long sides. Only a gable
 * has a ridge; for the other styles the answer is that same default.
 */
export function ridgeAlongX(roof: RoofShapeInput, width: number, depth: number, cutout?: FootprintCutout | null): boolean {
  const shape = roofShapeOf(roof);
  // On an L the ridge that runs through is the main wing's (#785).
  if (cutout && shape.style === 'gable') return lRoofMainAxis(shape, width, depth, cutout) === 'x';
  if (shape.style === 'gable' && shape.ridge) return shape.ridge === 'x';
  return width >= depth;
}

/**
 * Rise of the roof above its base for a footprint: the gable ridge or the
 * hipped apex (a flat roof is its slab). A gable rises half the span across
 * its ridge, at most 2.5 m; the hipped pyramid 0.45 of its shorter side, at
 * most 2.2 m; then the pitch scales either.
 */
export function roofPeakHeight(roof: RoofShapeInput, width: number, depth: number, cutout?: FootprintCutout | null): number {
  const shape = roofShapeOf(roof);
  const wings = cutout ? lRoofWings(shape, { width, height: depth, cutout }) : null;
  if (wings) return Math.max(...wings.map((wing) => wing.peak));
  const w = width + ROOF_EAVE_OVERHANG * 2;
  const d = depth + ROOF_EAVE_OVERHANG * 2;
  const pitch = shape.pitch === undefined ? DEFAULT_ROOF_PITCH : clampRoofPitch(shape.pitch);
  switch (shape.style) {
    case 'gable': {
      const span = ridgeAlongX(shape, width, depth) ? d : w;
      return Math.min(2.5, span * 0.5) * pitch;
    }
    case 'hipped':
      return Math.min(2.2, Math.min(w, d) * 0.45) * pitch;
    case 'flat':
      return FLAT_ROOF_THICKNESS;
    case 'none':
      return 0;
  }
}

/**
 * The steepest slope's angle in degrees, for the panel to name the pitch: a
 * gable's across its ridge, a hipped roof's over its shorter side. 0 for a
 * flat roof or none.
 */
export function roofPitchDegrees(roof: RoofShapeInput, width: number, depth: number, cutout?: FootprintCutout | null): number {
  const shape = roofShapeOf(roof);
  if (shape.style !== 'gable' && shape.style !== 'hipped') return 0;
  // An L names its main wing's slope, which the other wing shares unless it is the wider one (#785).
  const main = cutout ? lRoofWings(shape, { width, height: depth, cutout })?.[0] : undefined;
  if (main) return (Math.atan(main.slope) * 180) / Math.PI;
  const w = width + ROOF_EAVE_OVERHANG * 2;
  const d = depth + ROOF_EAVE_OVERHANG * 2;
  const run = shape.style === 'gable' ? (ridgeAlongX(shape, width, depth) ? d : w) / 2 : Math.min(w, d) / 2;
  return (Math.atan2(roofPeakHeight(shape, width, depth), run) * 180) / Math.PI;
}

/** Whether the roof slopes down to `side`: a gable to its two eaves, a hipped roof to all four, a flat one to none. */
export function roofSlopes(roof: RoofShapeInput, width: number, depth: number, side: WallId): boolean {
  const shape = roofShapeOf(roof);
  if (shape.style === 'hipped') return true;
  if (shape.style !== 'gable') return false;
  const northSouth = side === 'north' || side === 'south';
  return ridgeAlongX(shape, width, depth) === northSouth;
}

/**
 * Where a dormer goes when a gable's ridge turns: to the slope across the
 * other axis. North and east swap, as do south and west, so turning the
 * ridge back returns every dormer to its side.
 */
export const TURNED_SIDE: Record<WallId, WallId> = { north: 'east', east: 'north', south: 'west', west: 'south' };

/**
 * The roof as an L builds it on a terrace (#785): with party walls east or
 * west, a gable's main wing is the one whose ridge runs along x, as on a
 * rectangle, so no north–south ridge runs gable to gable into the attached
 * houses. Anything else is `roof` itself.
 */
export function roofAsBuilt<R extends RoofShape>(roof: R, house: { cutout?: FootprintCutout | null | undefined; neighbours?: { west?: boolean | undefined; east?: boolean | undefined } | undefined }): R {
  if (!house.cutout || roof.style !== 'gable' || roof.ridge === 'x' || !partyWallsHoldRidge(house.neighbours)) return roof;
  return { ...roof, ridge: 'x' };
}

/**
 * Whether party-wall neighbours stand against our east or west wall (#916).
 * A north–south ridge would then run our eaves, and any dormer on those
 * slopes, into the attached houses, so the reducer refuses it.
 */
export function partyWallsHoldRidge(neighbours: { west?: boolean | undefined; east?: boolean | undefined } | undefined): boolean {
  return neighbours?.west === true || neighbours?.east === true;
}

// ---------------------------------------------------------------------------
// The roof over an L (#785)
// ---------------------------------------------------------------------------

/**
 * One wing of the roof over an L-shaped house. The L is two rectangles that
 * share the corner diagonal from the cut: the "x wing" runs the full width,
 * the "z wing" the full depth. A gable roof is the main wing's ridge running
 * the wing's whole length, gable to gable, and the other wing's ridge running
 * from its own gable end into the main ridge, the valleys forming where the
 * slopes meet. A hipped roof is the two wings' hip roofs at one slope, joined
 * the same way: their union is the L's hip roof, with a valley at the inner
 * corner. Pure numbers; `lib/l-roof.ts` turns them into faces.
 */
export interface RoofWing {
  /** The axis the ridge runs along; `along` is that coordinate, `across` the other one. */
  axis: RoofRidge;
  main: boolean;
  /** The wing's walls along the ridge: a gable's body ends here, the verges run on past. */
  along: [number, number];
  /** Which ends are gable ends (the main wing's both, the other's outer one); a hip has none. */
  gableEnds: [WallId | null, WallId | null];
  /** The ridge line's coordinate across the wing. */
  ridgeAt: number;
  /** Half the span across the ridge, out to the eaves (overhang included). */
  halfSpan: number;
  /** Rise of the ridge above the eaves. */
  peak: number;
  /** Rise per metre of run on every slope of the wing; a hip's ends share it, so its ridge is `slope` × its shorter half. */
  slope: number;
  /**
   * A gable's side wing only: the stretch across it that lies between the
   * main wing's gable walls, and where along it the eaves outside that
   * stretch begin. Out past a main gable wall the side wing's eave runs only
   * from the main wing's eave to its own gable, so it never shows as a ledge
   * in front of the main gable.
   */
  under?: { across: [number, number]; eavesFrom: number };
}

/** What an L roof depends on: `height` is the depth, as on `RoomLayout`. */
export interface LRoofBuilding {
  width: number;
  height: number;
  cutout?: FootprintCutout | null | undefined;
}

/** The two wings' wall rectangles of an L, or null for a rectangle. */
function lWingRects(building: LRoofBuilding): { x: [number, number, number, number]; z: [number, number, number, number] } | null {
  const notch = cutoutRect(building);
  const corner = building.cutout?.corner;
  if (!notch || !corner) return null;
  const hw = building.width / 2;
  const hd = building.height / 2;
  const north = corner.startsWith('n');
  const east = corner.endsWith('e');
  return {
    // x0, x1, z0, z1
    x: north ? [-hw, hw, notch.z1, hd] : [-hw, hw, -hd, notch.z0],
    z: east ? [-hw, notch.x0, -hd, hd] : [notch.x1, hw, -hd, hd],
  };
}

/**
 * Which wing's ridge runs through on an L gable: the one the house chose with
 * `ridge`, else the wider wing (its ridge stands higher), else the one along
 * the longer side.
 */
function lRoofMainAxis(roof: RoofShape, width: number, depth: number, cutout: FootprintCutout): RoofRidge {
  if (roof.style === 'gable' && roof.ridge) return roof.ridge;
  const rects = lWingRects({ width, height: depth, cutout });
  if (!rects) return width >= depth ? 'x' : 'z';
  const spanX = rects.x[3] - rects.x[2];
  const spanZ = rects.z[1] - rects.z[0];
  if (Math.abs(spanX - spanZ) > 1e-9) return spanX > spanZ ? 'x' : 'z';
  return width >= depth ? 'x' : 'z';
}

/**
 * The wings of a pitched roof over an L, main wing first, or null when the
 * house is a rectangle or the roof isn't pitched. Both wings share the main
 * wing's slope; on a gable the other wing's ridge never stands above the
 * main one, so a wider side wing under a chosen ridge is pitched lower.
 */
export function lRoofWings(roof: RoofShapeInput, building: LRoofBuilding): RoofWing[] | null {
  const shape = roofShapeOf(roof);
  if (shape.style !== 'gable' && shape.style !== 'hipped') return null;
  const rects = lWingRects(building);
  const corner = building.cutout?.corner;
  if (!rects || !corner || !building.cutout) return null;
  const pitch = shape.pitch === undefined ? DEFAULT_ROOF_PITCH : clampRoofPitch(shape.pitch);
  const o = ROOF_EAVE_OVERHANG;
  const [xx0, xx1, xz0, xz1] = rects.x;
  const [zx0, zx1, zz0, zz1] = rects.z;
  const north = corner.startsWith('n');
  const east = corner.endsWith('e');

  if (shape.style === 'hipped') {
    // Each wing is a whole hip roof over its rectangle; the one whose shorter
    // side is longer sets the slope, as a rectangle's would.
    const xWing = { axis: 'x' as const, along: [xx0, xx1] as [number, number], ridgeAt: (xz0 + xz1) / 2, halfSpan: (xz1 - xz0) / 2 + o };
    const zWing = { axis: 'z' as const, along: [zz0, zz1] as [number, number], ridgeAt: (zx0 + zx1) / 2, halfSpan: (zx1 - zx0) / 2 + o };
    const shorter = (wing: typeof xWing | typeof zWing) => Math.min(wing.halfSpan, (wing.along[1] - wing.along[0]) / 2 + o);
    const [main, other] = shorter(xWing) >= shorter(zWing) ? [xWing, zWing] : [zWing, xWing];
    const peak = Math.min(2.2, shorter(main) * 2 * 0.45) * pitch;
    const slope = peak / shorter(main);
    return [
      { ...main, main: true, gableEnds: [null, null], peak, slope },
      { ...other, main: false, gableEnds: [null, null], peak: slope * shorter(other), slope },
    ];
  }

  const axis = lRoofMainAxis(shape, building.width, building.height, building.cutout);
  const xHalf = (xz1 - xz0) / 2 + o;
  const zHalf = (zx1 - zx0) / 2 + o;
  const mainHalf = axis === 'x' ? xHalf : zHalf;
  const otherHalf = axis === 'x' ? zHalf : xHalf;
  const peak = Math.min(2.5, mainHalf) * pitch;
  const otherPeak = Math.min(peak, (peak / mainHalf) * otherHalf);
  if (axis === 'x') {
    // The x wing runs west gable to east gable; the z wing from its outer end (the cut's side) into that ridge.
    const ridgeAt = (xz0 + xz1) / 2;
    return [
      { axis: 'x', main: true, along: [xx0, xx1], gableEnds: ['west', 'east'], ridgeAt, halfSpan: xHalf, peak, slope: peak / xHalf },
      {
        axis: 'z',
        main: false,
        along: north ? [zz0, ridgeAt] : [ridgeAt, zz1],
        gableEnds: north ? ['north', null] : [null, 'south'],
        ridgeAt: (zx0 + zx1) / 2,
        halfSpan: zHalf,
        peak: otherPeak,
        slope: otherPeak / zHalf,
        under: { across: [xx0, xx1], eavesFrom: north ? ridgeAt - xHalf : ridgeAt + xHalf },
      },
    ];
  }
  const ridgeAt = (zx0 + zx1) / 2;
  return [
    { axis: 'z', main: true, along: [zz0, zz1], gableEnds: ['north', 'south'], ridgeAt, halfSpan: zHalf, peak, slope: peak / zHalf },
    {
      axis: 'x',
      main: false,
      along: east ? [ridgeAt, xx1] : [xx0, ridgeAt],
      gableEnds: east ? [null, 'east'] : ['west', null],
      ridgeAt: (xz0 + xz1) / 2,
      halfSpan: xHalf,
      peak: otherPeak,
      slope: otherPeak / xHalf,
      under: { across: [zz0, zz1], eavesFrom: east ? ridgeAt + zHalf : ridgeAt - zHalf },
    },
  ];
}
