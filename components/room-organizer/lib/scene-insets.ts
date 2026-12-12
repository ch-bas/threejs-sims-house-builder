/**
 * Framing the house in the part of the 3D canvas the HUD leaves visible.
 *
 * On a phone the HUD panels cover a large share of the canvas, so a camera
 * that frames the house for the whole canvas puts most of it under the
 * panels. These helpers find the largest unobstructed rectangle of the
 * canvas and the camera pose that fits the house inside it. The camera keeps
 * orbiting the house centre; a projection shift (`setViewOffset`) moves that
 * centre to the middle of the visible rectangle.
 *
 * Pure: rects in, numbers out. The hook reads the DOM rects.
 */

import { isInsideBuilding, shellWalls, type FootprintBuilding } from './footprint';

export type Vec3 = readonly [number, number, number];

/** The orbit lens, vertical degrees: near architectural photography (#753). */
export const ORBIT_FOV_DEG = 40;
/** First person keeps a wide view: a long lens indoors feels like tunnel vision. */
export const WALK_FOV_DEG = 75;
/** How much further back the orbit lens stands than `WALK_FOV_DEG` to fill the same height. */
export const ORBIT_LENS_SCALE = Math.tan((WALK_FOV_DEG * Math.PI) / 360) / Math.tan((ORBIT_FOV_DEG * Math.PI) / 360);
/** The lowest orbit: through 40° this keeps the moon and stars in frame. */
export const ORBIT_MAX_POLAR = Math.PI / 2.2;
/** The orbit near plane, and its share of the orbit distance past that. */
const ORBIT_NEAR = 0.3;
const ORBIT_NEAR_PER_METRE = 1 / 60;

/**
 * The orbit near plane for a camera this far from its target. Depth precision
 * goes with the near plane, so a 60 m house framed from 190 m shows its wall
 * gaps as dashes at 0.3 (#753). Something this close to the camera is already
 * out of the picture, so moving the plane out with the camera costs nothing.
 */
export function orbitNear(distance: number): number {
  return Math.max(ORBIT_NEAR, distance * ORBIT_NEAR_PER_METRE);
}

/** How far above the ground the orbit camera stays, metres. */
const ORBIT_GROUND_CLEARANCE = 0.5;

/** The orbit camera's height over ground at `groundY`: a slope can't swallow it. */
export function clearOfGround(y: number, groundY: number): number {
  return Math.max(y, groundY + ORBIT_GROUND_CLEARANCE);
}

/** Where the orbit camera starts, looking at the origin: the classic (0, 8, 8) view. */
export const ORBIT_START: Vec3 = [0, 8 * ORBIT_LENS_SCALE, 8 * ORBIT_LENS_SCALE];

/** A rectangle in CSS pixels, edges inclusive of `left`/`top`. */
export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Viewports at least this wide AND tall keep the classic desktop framing,
 * untouched (the HUD sits at the edges there and the house already fits).
 */
const DESKTOP_MIN_WIDTH = 1101;
const DESKTOP_MIN_HEIGHT = 701;

/** How far each edge of a canvas is covered, in CSS pixels. */
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** The insets that leave `region` free inside `bounds` (both in the same space). */
export function insetsFromRegion(bounds: Rect, region: Rect): Insets {
  return {
    top: Math.max(0, region.top - bounds.top),
    right: Math.max(0, bounds.right - region.right),
    bottom: Math.max(0, bounds.bottom - region.bottom),
    left: Math.max(0, region.left - bounds.left),
  };
}

export function isCompactViewport(width: number, height: number): boolean {
  return width < DESKTOP_MIN_WIDTH || height < DESKTOP_MIN_HEIGHT;
}

/**
 * `isCompactViewport` as a media query, for a panel that is an occluder only
 * where the plan fits around occluders (#1188): on a desktop window it would
 * move the plan.
 */
export const COMPACT_VIEWPORT_QUERY = `(max-width: ${DESKTOP_MIN_WIDTH - 1}px), (max-height: ${DESKTOP_MIN_HEIGHT - 1}px)`;

/**
 * The visible region falls back to the whole canvas only when the largest
 * free rectangle is a sliver, narrower or shorter than this in CSS pixels:
 * the gap between two panels, or a mis-measured occluder. Anything larger
 * is a real band, and the house is framed in it even when that frames it
 * small (an unfolded wall panel in landscape leaves about 100 px): framing
 * for the whole canvas would put it under the panels instead.
 */
export const MIN_REGION_PX = 64;

function rectWidth(r: Rect): number {
  return r.right - r.left;
}

function rectHeight(r: Rect): number {
  return r.bottom - r.top;
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

function clip(r: Rect, to: Rect): Rect | null {
  const out = {
    left: Math.max(r.left, to.left),
    top: Math.max(r.top, to.top),
    right: Math.min(r.right, to.right),
    bottom: Math.min(r.bottom, to.bottom),
  };
  return out.right > out.left && out.bottom > out.top ? out : null;
}

/**
 * The largest-area rectangle inside `bounds` that overlaps no occluder,
 * in `bounds`' coordinate space. Brute force over the occluders' edges:
 * the HUD has a handful of panels, so this is a few thousand cheap tests,
 * run only when the camera is framed.
 */
export function visibleRegion(bounds: Rect, occluders: readonly Rect[]): Rect {
  const blocks = occluders.map((o) => clip(o, bounds)).filter((o): o is Rect => o !== null);
  if (blocks.length === 0) return bounds;

  const xs = uniqueSorted([bounds.left, bounds.right, ...blocks.flatMap((b) => [b.left, b.right])]);
  const ys = uniqueSorted([bounds.top, bounds.bottom, ...blocks.flatMap((b) => [b.top, b.bottom])]);

  let best: Rect | null = null;
  let bestArea = 0;
  for (let i = 0; i < xs.length; i++) {
    for (let j = i + 1; j < xs.length; j++) {
      const left = xs[i]!;
      const right = xs[j]!;
      // Taller-first scan over y pairs; break as soon as a band is blocked,
      // since every taller band starting at the same top is blocked too.
      for (let k = 0; k < ys.length; k++) {
        const top = ys[k]!;
        for (let m = k + 1; m < ys.length; m++) {
          const candidate = { left, top, right, bottom: ys[m]! };
          if (blocks.some((b) => overlaps(candidate, b))) break;
          const area = (right - left) * (candidate.bottom - top);
          if (area > bestArea) {
            bestArea = area;
            best = candidate;
          }
        }
      }
    }
  }

  return best && !isSliver(best) ? best : bounds;
}

/** Too thin in either dimension to frame anything in. */
export function isSliver(region: Rect): boolean {
  return rectWidth(region) < MIN_REGION_PX || rectHeight(region) < MIN_REGION_PX;
}

function uniqueSorted(values: number[]): number[] {
  return [...new Set(values)].sort((a, b) => a - b);
}

export interface FrameInput {
  /** Canvas size in CSS pixels. */
  canvasWidth: number;
  canvasHeight: number;
  /** The visible region, in canvas-local CSS pixels. */
  region: Rect;
  /** The camera's vertical field of view, in degrees. */
  fovDeg: number;
  /** Axis-aligned box to frame (world metres). */
  boxMin: Vec3;
  boxMax: Vec3;
  /** Direction from the orbit target towards the camera; need not be unit. */
  direction: Vec3;
  /** Empty space kept around the box, as a share of the region (0.08 = 8%). */
  margin?: number;
}

export interface Frame {
  position: Vec3;
  target: Vec3;
  /**
   * The `x`/`y` for `camera.setViewOffset(w, h, x, y, w, h)`: shifts the
   * projection so the target lands in the middle of the visible region.
   */
  offsetX: number;
  offsetY: number;
  /** The box's projected size on screen, in CSS pixels. */
  extentWidth: number;
  extentHeight: number;
  /**
   * The larger projected side of the box's floor face, in CSS pixels: the
   * footprint, which always shows, while the walls above may be cut away.
   */
  floorExtent: number;
}

const DEFAULT_MARGIN = 0.08;

/** The view-offset `x`/`y` that puts the projection centre in the middle of `region`. */
export function regionViewOffset(canvasWidth: number, canvasHeight: number, region: Rect): { offsetX: number; offsetY: number } {
  return {
    offsetX: canvasWidth / 2 - (region.left + region.right) / 2,
    offsetY: canvasHeight / 2 - (region.top + region.bottom) / 2,
  };
}

/**
 * The camera pose that fits the whole box inside the visible region, looking
 * at the box centre along `direction`. Exact for a perspective camera: each
 * corner gives the distance at which it touches the region's edge, and the
 * farthest of those wins.
 */
export function frameBox(input: FrameInput): Frame {
  const { canvasWidth: w, canvasHeight: h, region, boxMin, boxMax } = input;
  const margin = input.margin ?? DEFAULT_MARGIN;
  const target: Vec3 = [
    (boxMin[0] + boxMax[0]) / 2,
    (boxMin[1] + boxMax[1]) / 2,
    (boxMin[2] + boxMax[2]) / 2,
  ];

  const back = normalize(input.direction);
  const forward: Vec3 = [-back[0], -back[1], -back[2]];
  // Camera basis as three's lookAt builds it (world up = +Y).
  let right = cross(forward, [0, 1, 0]);
  if (length(right) < 1e-6) right = [1, 0, 0];
  right = normalize(right);
  const up = cross(right, forward);

  // Half-extent tangents of the region (not the canvas): a pixel spans
  // 2·tan(fov/2)/h of tangent, whichever axis it is on.
  const tanPerPx = (2 * Math.tan((input.fovDeg * Math.PI) / 360)) / h;
  const shrink = 1 / (1 + 2 * margin);
  const tanX = (rectWidth(region) / 2) * tanPerPx * shrink;
  const tanY = (rectHeight(region) / 2) * tanPerPx * shrink;

  let distance = 0;
  for (const x of [boxMin[0], boxMax[0]]) {
    for (const y of [boxMin[1], boxMax[1]]) {
      for (const z of [boxMin[2], boxMax[2]]) {
        const q: Vec3 = [x - target[0], y - target[1], z - target[2]];
        // Depth of the corner in front of the camera is distance − q·back.
        const along = dot(q, back);
        distance = Math.max(
          distance,
          along + Math.abs(dot(q, right)) / tanX,
          along + Math.abs(dot(q, up)) / tanY
        );
      }
    }
  }

  // Projected size: each corner's offset from the projection centre, in px.
  const xs: number[] = [];
  const ys: number[] = [];
  const floorXs: number[] = [];
  const floorYs: number[] = [];
  for (const x of [boxMin[0], boxMax[0]]) {
    for (const y of [boxMin[1], boxMax[1]]) {
      for (const z of [boxMin[2], boxMax[2]]) {
        const q: Vec3 = [x - target[0], y - target[1], z - target[2]];
        const depth = distance - dot(q, back);
        const px = dot(q, right) / depth / tanPerPx;
        const py = dot(q, up) / depth / tanPerPx;
        xs.push(px);
        ys.push(py);
        if (y === boxMin[1]) {
          floorXs.push(px);
          floorYs.push(py);
        }
      }
    }
  }
  const span = (values: number[]) => Math.max(...values) - Math.min(...values);

  return {
    position: [target[0] + back[0] * distance, target[1] + back[1] * distance, target[2] + back[2] * distance],
    target,
    ...regionViewOffset(w, h, region),
    extentWidth: span(xs),
    extentHeight: span(ys),
    floorExtent: Math.max(span(floorXs), span(floorYs)),
  };
}

/**
 * The safety net for a mis-measured occluder (a transparent container much
 * bigger than what it paints): a framed footprint whose long side comes out
 * under this many CSS pixels is a thumbnail, not a framing.
 */
export const MIN_FOOTPRINT_PX = 48;
/** ...but only when the whole canvas would frame it at least this much larger. */
const FALLBACK_GAIN = 2;

/**
 * `frameBox` in the visible region, falling back to the whole canvas when
 * the region is a sliver (`isSliver`), or when the footprint framed in it
 * would be a thumbnail (`MIN_FOOTPRINT_PX`) that the whole canvas would
 * frame far larger. A small but real band (a landscape phone with a wall
 * panel unfolded, a tablet's strip between the top pills and the dock)
 * frames the house small, which beats framing it under the panels.
 */
export function frameInRegion(input: FrameInput): Frame & { fellBack: boolean } {
  const whole = { left: 0, top: 0, right: input.canvasWidth, bottom: input.canvasHeight };
  if (isSliver(input.region)) return { ...frameBox({ ...input, region: whole }), fellBack: true };
  const framed = frameBox(input);
  if (framed.floorExtent >= MIN_FOOTPRINT_PX) return { ...framed, fellBack: false };
  const wide = frameBox({ ...input, region: whole });
  return wide.floorExtent >= framed.floorExtent * FALLBACK_GAIN ? { ...wide, fellBack: true } : { ...framed, fellBack: false };
}

export interface HouseShape {
  /** Footprint, metres. */
  width: number;
  depth: number;
  /** Eaves height: the top of the highest storey. */
  height: number;
  /**
   * The roof while it is on screen: its rise above the eaves and how far
   * its eaves overhang the walls. Null when the roof is hidden.
   */
  roof: { peak: number; overhang: number } | null;
}

/** The box to frame: the footprint up to the eaves, plus the roof when it shows. */
export function houseFrameBox(house: HouseShape): { boxMin: Vec3; boxMax: Vec3 } {
  const overhang = house.roof ? Math.max(0, house.roof.overhang) : 0;
  const halfW = Math.max(1, house.width) / 2 + overhang;
  const halfD = Math.max(1, house.depth) / 2 + overhang;
  const top = Math.max(0, house.height) + (house.roof ? Math.max(0, house.roof.peak) : 0);
  return { boxMin: [-halfW, 0, -halfD], boxMax: [halfW, top, halfD] };
}

/** Shortest pull-back of focus-on-item, and metres of it per metre of item. */
const FOCUS_MIN_DISTANCE = 4;
const FOCUS_DISTANCE_PER_METRE = 3.2;
/** How far from the walls and ceiling a covered focus keeps the camera. */
const FOCUS_ROOM_MARGIN = 0.3;

/** A wall in plan, world metres. */
interface PlanWall {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
}

/** The storey around a focused item, when something is drawn above it. */
export interface FocusCover {
  /** Floor to ceiling, metres. */
  storeyHeight: number;
  /** The house, whose footprint keeps the camera in and the outside out. */
  building: FootprintBuilding;
  /** The storey's partitions. */
  walls: readonly PlanWall[];
  /**
   * Nothing above, but the walls stand (#783): the camera keeps its height
   * over them, and only turns away from a wall that would hide the item.
   */
  open?: boolean;
  /**
   * The shell walls built on the storey, when some are not (a hidden side,
   * a traced ground floor): the garden and open-sky views see past the rest.
   */
  shell?: readonly PlanWall[];
}

/**
 * The context focus-on-item frames in, or null for the plain diagonal. A
 * roof or a storey above covers the item; with neither, only walls fully up
 * can hide it: cutaway and walls-down keep the plain view (#783).
 */
export function focusCoverFor(input: {
  covered: boolean;
  wallDisplay: 'up' | 'cutaway' | 'down';
  storeyHeight: number;
  building: FootprintBuilding;
  walls: readonly PlanWall[];
  hiddenSides: readonly string[];
  /** No shell walls are built (a traced ground floor). */
  noShell: boolean;
}): FocusCover | null {
  const { covered, wallDisplay, storeyHeight, building, walls, hiddenSides, noShell } = input;
  const all = shellWalls(building);
  const built = noShell ? [] : all.filter((wall) => !hiddenSides.includes(wall.side));
  const shell = built.length === all.length ? {} : { shell: built };
  if (covered) return { storeyHeight, building, walls, ...shell };
  return wallDisplay === 'up' ? { storeyHeight, building, walls, open: true, ...shell } : null;
}

/** Share of the way from `from` along `step` at which it meets `wall`, or null. */
function wallCrossing(from: { x: number; z: number }, step: { x: number; z: number }, wall: PlanWall): number | null {
  const wx = wall.x2 - wall.x1;
  const wz = wall.z2 - wall.z1;
  const across = step.x * wz - step.z * wx;
  if (Math.abs(across) < 1e-9) return null;
  const dx = wall.x1 - from.x;
  const dz = wall.z1 - from.z;
  const along = (dx * wz - dz * wx) / across;
  const onWall = (dx * step.z - dz * step.x) / across;
  return along > 0 && along <= 1 && onWall >= 0 && onWall <= 1 ? along : null;
}

/**
 * A garden item is seen from outside the house: the diagonal away from the
 * middle first, then the others, taking the first whose view crosses no
 * built shell wall, so it never ends inside a wing. In an L's deep notch the away side can be the other wing
 * (#783). With none clear, the one that backs furthest before a wall.
 */
function gardenFocusOffset(
  target: { x: number; z: number },
  back: number,
  up: number,
  walls: readonly PlanWall[],
  awayX: number,
  awayZ: number
): Vec3 {
  const margin = FOCUS_ROOM_MARGIN / back;
  let best = { x: awayX * back, z: awayZ * back };
  let bestReach = 0;
  for (const [x, z] of [[awayX, awayZ], [awayX, -awayZ], [-awayX, awayZ], [-awayX, -awayZ]] as const) {
    const step = { x: x * back, z: z * back };
    const share = walls.reduce((nearest, wall) => {
      const crossing = wallCrossing(target, step, wall);
      return crossing === null ? nearest : Math.min(nearest, crossing - margin);
    }, 1);
    if (share >= 1) return [step.x, up, step.z];
    if (share > bestReach) {
      bestReach = share;
      best = { x: step.x * share, z: step.z * share };
    }
  }
  return [best.x, up, best.z];
}

/**
 * Where focus-on-item puts the camera, relative to the item on its floor. The
 * distance fits the item's largest side. With a roof or a storey above, an
 * item indoors is seen from inside its room: of the four diagonals, the one
 * that backs furthest away before a wall, the open side first on a tie. A
 * tight room leaves the camera close and steep. Open to the sky with the
 * walls up, it keeps its height and takes a diagonal no wall hides the item
 * from, or failing that stays over the room. A garden item is seen from the
 * side away from the house.
 */
export function focusOffset(target: { x: number; z: number }, size: number, cover: FocusCover | null): Vec3 {
  const distance = Math.max(FOCUS_MIN_DISTANCE, size * FOCUS_DISTANCE_PER_METRE);
  const back = distance * 0.6;
  const up = distance * 0.8;
  if (!cover) return [back, up, back];
  const awayX = target.x < 0 ? -1 : 1;
  const awayZ = target.z < 0 ? -1 : 1;
  if (!isInsideBuilding(cover.building, target.x, target.z)) {
    return gardenFocusOffset(target, back, up, cover.shell ?? shellWalls(cover.building), awayX, awayZ);
  }

  const walls = [...shellWalls(cover.building), ...cover.walls];
  const diagonals = [[-awayX, -awayZ], [-awayX, awayZ], [awayX, -awayZ], [awayX, awayZ]] as const;
  if (cover.open) {
    const standing = [...(cover.shell ?? shellWalls(cover.building)), ...cover.walls];
    // The sight line climbs from the item to the camera: a wall it crosses
    // low enough to stand in it hides the item. The plain diagonal first,
    // so a view nothing blocks is the one it always was.
    const clear = (step: { x: number; z: number }): boolean =>
      standing.every((wall) => {
        const crossing = wallCrossing(target, step, wall);
        return crossing === null || crossing * up >= cover.storeyHeight;
      });
    for (const [x, z] of [[1, 1], ...diagonals] as const) {
      if (clear({ x: x * back, z: z * back })) return [x * back, up, z * back];
    }
  }
  const margin = FOCUS_ROOM_MARGIN / back;
  const reach = (step: { x: number; z: number }): number =>
    walls.reduce((nearest, wall) => {
      const crossing = wallCrossing(target, step, wall);
      return crossing === null ? nearest : Math.min(nearest, crossing - margin);
    }, 1);
  let best = { x: 0, z: 0 };
  let bestReach = 0;
  for (const [x, z] of diagonals) {
    const step = { x: x * back, z: z * back };
    const share = reach(step);
    if (share > bestReach) {
      bestReach = share;
      best = { x: step.x * share, z: step.z * share };
    }
  }
  return [best.x, cover.open ? up : Math.min(up, cover.storeyHeight - FOCUS_ROOM_MARGIN), best.z];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function length(a: Vec3): number {
  return Math.hypot(a[0], a[1], a[2]);
}

function normalize(a: Vec3): Vec3 {
  const len = length(a) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
}
