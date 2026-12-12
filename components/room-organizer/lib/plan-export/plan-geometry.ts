/**
 * Shared plan-space maths for the SVG and DXF exporters (#230).
 *
 * The emitters must reproduce the geometry the 2D top-down view draws, but
 * canvas-2d/render.ts is being refactored by another workstream and must not
 * be imported for its private helpers or modified. Where its maths is not
 * exported, the few relevant lines are duplicated here with a comment naming
 * the source; everything exported (e.g. `rotatedHalfExtents`) is reused from
 * lib/geometry.ts as render.ts itself does.
 */

import { DEFAULT_VISION_FOV_DEG, DEFAULT_VISION_RANGE_M, GRID_SIZE_METERS } from '../constants';
import { customOutline, hasCustomOutline } from '../custom-furniture';
import { shownBalconies } from '../extensions';
import { floorHoleOutlines } from '../floor-holes';
import { footprintOutline, isInsideBuilding, shellWalls, shellWallSpan, type FootprintBuilding, type ShellWallId } from '../footprint';
import { formatMetres, getDisplayUnit, localiseDecimal, type LengthUnit } from '../format';
import { shownGrounds } from '../grounds';
import { t } from '../i18n';
import { itemLabel } from '../i18n/names';
import { INTERIOR_WALL_THICKNESS, isOpening, isWallMounted } from '../opening-snap';
import {
  BIFOLD_PLAN_ANGLE,
  DOOR_FRAME,
  SLIDING_PANE_SHARE,
  SLIDING_WINDOW_PANE_SHARE,
  WINDOW_FRAME,
  WINDOW_SASH_OFFSET_SHARE,
  doorLeafSpans,
  doorStyle,
  sidelightLeafWidth,
  windowStyle,
} from '../opening-style';
import { SHUTTER_GAP, openingOutsideSide, shutterSides, type OpeningWallContext } from '../opening-walls';
import { computeFloorOpenings, floorOpeningOutline, floorStairHeadroom, stairPlanSymbol, stairTreadLines } from '../stairs';
import { entrancePlanOutline, planFloorIndex } from '../street';
import type { FloorLayout, FurnitureItem, RoomLayout, WallId } from '../types';

/**
 * The annotation band around an SVG plan, in px. Here rather than in svg.ts
 * so the print-scale maths can read it without loading the exporter (#589).
 */
export const DEFAULT_SVG_MARGIN = 60;

/** A placed item: `position` narrowed to non-optional. */
export type PlacedItem = FurnitureItem & { position: NonNullable<FurnitureItem['position']> };

export interface PlanItems {
  /** Doors and windows — drawn as wall marks, not footprint rects. */
  openings: PlacedItem[];
  /** Everything else with a position — drawn as rotated footprint rects. */
  furniture: PlacedItem[];
}

/** Split a floor's placed items into wall openings vs. footprint furniture. */
export function splitPlanItems(items: readonly FurnitureItem[]): PlanItems {
  const openings: PlacedItem[] = [];
  const furniture: PlacedItem[] = [];
  for (const item of items) {
    if (!item.position) continue;
    const placed = item as PlacedItem;
    if (isOpening(item.type)) openings.push(placed);
    else furniture.push(placed);
  }
  return { openings, furniture };
}

/**
 * The four footprint corners of a rotated item, in world metres (x right,
 * z down, origin at the room centre), wound clockwise when viewed top-down.
 *
 * Matches canvas-2d/render.ts `drawFurniture`, which rotates the canvas by
 * `-(item.rotation)` (canvas rotate() is clockwise while Three's rotateY is
 * CCW): a local offset (lx, lz) maps to
 *   (lx·cosθ + lz·sinθ, −lx·sinθ + lz·cosθ).
 * Consistent with `rotatedHalfExtents` in lib/footprint.ts, whose AABB is the
 * max |x|/|z| of these corners.
 */
export function itemWorldCorners(item: PlacedItem): Array<{ x: number; z: number }> {
  const theta = item.rotation ?? 0;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  const hw = item.width / 2;
  const hd = item.depth / 2;
  const signs: ReadonlyArray<readonly [number, number]> = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  return signs.map(([sx, sz]) => ({
    x: item.position.x + sx * hw * cos + sz * hd * sin,
    z: item.position.z - sx * hw * sin + sz * hd * cos,
  }));
}

/**
 * The item's outline in world metres (#1110): the player's own L-shaped or
 * round piece by its shape (`customOutline`), anything else its four corners
 * (`itemWorldCorners`). Same rotation convention as the corners.
 */
export function itemWorldOutline(item: PlacedItem): Array<{ x: number; z: number }> {
  if (!hasCustomOutline(item)) return itemWorldCorners(item);
  const theta = item.rotation ?? 0;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  return customOutline(item).map((point) => ({
    x: item.position.x + point.x * cos + point.z * sin,
    z: item.position.z - point.x * sin + point.z * cos,
  }));
}

/**
 * Unit axes of a wall opening in world metres: `along` the wall (the item's
 * local +X) and `into` the room (the item's local +Z). For wall-snapped
 * rotations (see lib/opening-snap.ts, "the camera faces its local +Z: world
 * direction (sin r, cos r)") `into` points off the wall into the room.
 */
export function openingAxes(item: PlacedItem): {
  along: { x: number; z: number };
  into: { x: number; z: number };
} {
  const theta = item.rotation ?? 0;
  return {
    along: { x: Math.cos(theta), z: -Math.sin(theta) },
    into: { x: Math.sin(theta), z: Math.cos(theta) },
  };
}

/** A door's plan symbol, in world metres (#576). */
export interface DoorSwing {
  /** The jamb the leaf turns on: local −X, or +X on a mirrored door (#386). */
  hinge: { x: number; z: number };
  /** The other jamb: where the leaf's tip rests when it is shut. */
  strike: { x: number; z: number };
  /** The leaf's tip when it stands open, square to the wall: into the room, or out of it on a `swingOut` door (#917). */
  leafTip: { x: number; z: number };
}

/** The side of the wall a door swings to: its local +Z, or −Z when it opens out (#917). */
export function doorSwingDirection(item: Pick<FurnitureItem, 'rotation' | 'swingOut'>): { x: number; z: number } {
  const theta = item.rotation ?? 0;
  const sign = item.swingOut ? -1 : 1;
  return { x: sign * Math.sin(theta), z: sign * Math.cos(theta) };
}

/**
 * The swing the SVG (`renderOpening`) and DXF (`emitOpening`) draw and the 2D
 * plan shares: a leaf as wide as the opening, hinged at one jamb, opened into
 * the room (out of it on a `swingOut` door), with the arc its tip sweeps from
 * `strike` to `leafTip`.
 */
export function doorSwing(item: PlacedItem): DoorSwing {
  const { along } = openingAxes(item);
  const opens = doorSwingDirection(item);
  const side = item.mirrored ? 1 : -1;
  const half = item.width / 2;
  const hinge = { x: item.position.x + side * along.x * half, z: item.position.z + side * along.z * half };
  return {
    hinge,
    strike: { x: item.position.x - side * along.x * half, z: item.position.z - side * along.z * half },
    leafTip: { x: hinge.x + opens.x * item.width, z: hinge.z + opens.z * item.width },
  };
}

/**
 * Every swinging leaf of a door (#922), as `doorSwing` draws one: a single
 * door's, a double door's two half-width leaves hinged at both jambs, and
 * none for a sliding door or an archway.
 */
export function doorSwings(item: PlacedItem): DoorSwing[] {
  const leaves = doorLeafSpans(item);
  if (leaves.length === 1 && leaves[0]!.width === item.width) return [doorSwing(item)];
  const { along } = openingAxes(item);
  const opens = doorSwingDirection(item);
  const half = item.width / 2;
  return leaves.map(({ hinge: side, width, inset = 0 }) => {
    // A front door's leaf hangs inside its side light (#1034).
    const at = half - inset;
    const hinge = { x: item.position.x + side * along.x * at, z: item.position.z + side * along.z * at };
    return {
      hinge,
      strike: { x: hinge.x - side * along.x * width, z: hinge.z - side * along.z * width },
      leafTip: { x: hinge.x + opens.x * width, z: hinge.z + opens.z * width },
    };
  });
}

/**
 * The lines of a door with no swing (#922), shared by the plan, the SVG and
 * the DXF: a sliding door's two panes, each a little over half the opening,
 * one either side of the wall's centre line where they overlap; an archway's
 * head as two overhead lines along the wall faces (drawn dashed where the
 * format can). Catalogue II (#1034) adds: a barn door's leaf on the wall's
 * face with its rail running on past the opening (overhead); a pocket door's
 * leaf with the pocket it slides into (overhead); a bi-fold's two panels as a
 * zig-zag; a garage door shut across the opening, with where it lies open
 * under the ceiling (overhead); a front door's side lights; and on windows,
 * casement sashes swung out (overhead) and shutters folded back on the
 * outside face. Empty for any other opening. With the `building`, a barn
 * door hangs on the inside of an outer wall and shutters on its outside,
 * whichever way the opening is turned, and a partition window has no
 * shutters (`openingOutsideSide`); without it the door's +Z is the room.
 */
export function openingPlanMarks(item: PlacedItem, wallThickness: number, building?: OpeningWallContext): { solid: PlanSegment[]; overhead: PlanSegment[] } {
  const none = { solid: [], overhead: [] };
  if (item.type === 'window') return windowPlanMarks(item, wallThickness, building);
  if (item.type !== 'door') return none;
  const style = doorStyle(item);
  const { along, into } = openingAxes(item);
  const at = (a: number, i: number): PlanPoint => ({
    x: item.position.x + along.x * a + into.x * i,
    z: item.position.z + along.z * a + into.z * i,
  });
  const line = (a0: number, i0: number, a1: number, i1: number): PlanSegment => ({ from: at(a0, i0), to: at(a1, i1) });
  const half = item.width / 2;
  const inner = Math.max(0, item.width / 2 - DOOR_FRAME);
  // A mirrored door's group is flipped: what the mesh builds at local −X stands at +X.
  const flip = item.mirrored ? -1 : 1;
  const face = wallThickness / 2;
  switch (style) {
    case 'arch':
      return {
        solid: [],
        overhead: [-face, face].map((i) => ({ from: at(-half, i), to: at(half, i) })),
      };
    case 'sliding': {
      // As the mesh builds them: inside the casings, the fixed pane (local −X,
      // +X on a mirrored door, whose group is flipped) on the −Z side.
      const offset = wallThickness / 6;
      const pane = inner * 2 * SLIDING_PANE_SHARE;
      return {
        solid: [
          { from: at(flip * -inner, -offset), to: at(flip * (-inner + pane), -offset) },
          { from: at(flip * (inner - pane), offset), to: at(flip * inner, offset) },
        ],
        overhead: [],
      };
    }
    case 'barn': {
      // The leaf on the room face (an outer wall's inside), as wide as the
      // opening; its rail runs on over the wall to where it slides open (local +X).
      const outside = building ? openingOutsideSide(item, building) : 0;
      const leafFace = (outside === 0 ? 1 : -outside) * (face + BARN_PLAN_STANDOFF);
      return {
        solid: [line(-half, leafFace, half, leafFace)],
        overhead: [line(flip * -half, leafFace, flip * (half + item.width), leafFace)],
      };
    }
    case 'pocket':
      // The leaf shut in the middle of the wall; the pocket it slides into (local −X).
      return {
        solid: [line(-inner, 0, inner, 0)],
        overhead: [line(flip * -half, 0, flip * (-half - 2 * inner), 0)],
      };
    case 'bifold': {
      // Two panels from the hinge jamb (local −X), folded part-way into the
      // room (out of it when the door opens out): out to the fold and back to the wall line.
      const panel = inner;
      const side = item.swingOut ? -1 : 1;
      const foldA = -inner + panel * Math.cos(BIFOLD_PLAN_ANGLE);
      const foldI = side * panel * Math.sin(BIFOLD_PLAN_ANGLE);
      const tip = -inner + 2 * panel * Math.cos(BIFOLD_PLAN_ANGLE);
      return {
        solid: [line(flip * -inner, 0, flip * foldA, foldI), line(flip * foldA, foldI, flip * tip, 0)],
        overhead: [],
      };
    }
    case 'garage': {
      // Shut across the opening; open, it lies under the ceiling as deep as it is tall.
      const reach = face + item.height;
      return {
        solid: [line(-inner, 0, inner, 0)],
        overhead: [line(-inner, face, -inner, reach), line(-inner, reach, inner, reach), line(inner, reach, inner, face)],
      };
    }
    case 'sidelights': {
      // The fixed glass either side of the leaf, as a window's glass line.
      const leaf = sidelightLeafWidth(item.width) / 2;
      return { solid: [line(-inner, 0, -leaf, 0), line(leaf, 0, inner, 0)], overhead: [] };
    }
    case 'single':
    case 'double':
    case 'french':
    case 'glazed':
      return none;
  }
}

/** How far a barn door's leaf stands off the wall's face on the plan, metres. */
const BARN_PLAN_STANDOFF = 0.03;
/** The angle casement sashes are drawn swung out at on the plan (#1034). */
const CASEMENT_PLAN_ANGLE = Math.PI / 4;

/**
 * A window's own marks (#1034): casement sashes swung out, shutters folded
 * back, and a sliding window's two panes either side of the glass line, as
 * the mesh builds them (#621); none for the rest.
 */
function windowPlanMarks(item: PlacedItem, wallThickness: number, building?: OpeningWallContext): { solid: PlanSegment[]; overhead: PlanSegment[] } {
  const style = windowStyle(item);
  const { along, into } = openingAxes(item);
  const at = (a: number, i: number): PlanPoint => ({
    x: item.position.x + along.x * a + into.x * i,
    z: item.position.z + along.z * a + into.z * i,
  });
  const half = item.width / 2;
  // Casements open out, shutters fold back there: the outdoor side of an outer
  // wall, else the window's local −Z. A partition window has no shutters.
  const side = building ? openingOutsideSide(item, building) : -1;
  const sign = side === 0 ? -1 : side;
  const outside = sign * (wallThickness / 2);
  switch (style) {
    case 'casement': {
      const sash = half;
      const da = sash * Math.cos(CASEMENT_PLAN_ANGLE);
      const di = sash * Math.sin(CASEMENT_PLAN_ANGLE);
      return {
        solid: [],
        overhead: [
          { from: at(-half, outside), to: at(-half + da, outside + sign * di) },
          { from: at(half, outside), to: at(half - da, outside + sign * di) },
        ],
      };
    }
    case 'shuttered':
      if (side === 0) return { solid: [], overhead: [] };
      {
        // A shutter that would lie across the porch's gap is left off (#1034).
        const [minus, plus] = building ? shutterSides(item, building) : [true, true];
        return {
          solid: [
            ...(minus ? [{ from: at(-half - SHUTTER_GAP, outside), to: at(-half - SHUTTER_GAP - half, outside) }] : []),
            ...(plus ? [{ from: at(half + SHUTTER_GAP, outside), to: at(half + SHUTTER_GAP + half, outside) }] : []),
          ],
          overhead: [],
        };
      }
    case 'slider': {
      // Inside the frame, the −X pane (+X on a mirrored window, whose group
      // is flipped) on the −Z side, the other on +Z, overlapping in the middle.
      const flip = item.mirrored ? -1 : 1;
      const inner = Math.max(0, half - WINDOW_FRAME);
      const pane = inner * 2 * SLIDING_WINDOW_PANE_SHARE;
      // Where the mesh puts them: a share of the frame's depth either side of the glass.
      const offset = wallThickness * WINDOW_SASH_OFFSET_SHARE;
      return {
        solid: [
          { from: at(flip * -inner, -offset), to: at(flip * (-inner + pane), -offset) },
          { from: at(flip * (inner - pane), offset), to: at(flip * inner, offset) },
        ],
        overhead: [],
      };
    }
    case 'standard':
    case 'tall':
    case 'fixed':
    case 'round':
    case 'arched':
    case 'strip':
    case 'sash':
      return { solid: [], overhead: [] };
  }
}

/**
 * True when (x, z) is within `reach` of an open door's leaf (#576): the line
 * the plan draws out into the room, which the footprint in the wall doesn't
 * cover.
 */
export function isOnDoorLeaf(item: PlacedItem, x: number, z: number, reach: number): boolean {
  return doorSwings(item).some((swing) => isOnLeaf(swing, x, z, reach));
}

function isOnLeaf({ hinge, leafTip }: DoorSwing, x: number, z: number, reach: number): boolean {
  const dx = leafTip.x - hinge.x;
  const dz = leafTip.z - hinge.z;
  const length2 = dx * dx + dz * dz;
  if (length2 === 0) return false;
  const t = Math.max(0, Math.min(1, ((x - hinge.x) * dx + (z - hinge.z) * dz) / length2));
  return Math.hypot(x - (hinge.x + t * dx), z - (hinge.z + t * dz)) <= reach;
}

/**
 * The strip of wall an opening takes out, as four world corners: as wide as
 * the opening, `thickness` across the wall, centred on the opening.
 */
export function openingGap(item: PlacedItem, thickness: number): Array<{ x: number; z: number }> {
  const { along, into } = openingAxes(item);
  const hw = item.width / 2;
  const ht = thickness / 2;
  const signs: ReadonlyArray<readonly [number, number]> = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  return signs.map(([sa, si]) => ({
    x: item.position.x + sa * hw * along.x + si * ht * into.x,
    z: item.position.z + sa * hw * along.z + si * ht * into.z,
  }));
}

/**
 * World coordinates of the grid lines, anchored to the world centre so the
 * cells line up with `snapToGrid` — duplicated from canvas-2d/render.ts
 * `drawGrid` (corner-anchoring drifts by `(width/2 mod GRID_SIZE_METERS)`).
 */
export function gridLinePositions(extent: number): number[] {
  const half = extent / 2;
  const positions: number[] = [];
  for (let w = Math.ceil(-half / GRID_SIZE_METERS) * GRID_SIZE_METERS; w <= half; w += GRID_SIZE_METERS) {
    positions.push(w);
  }
  return positions;
}

export interface PlanPoint {
  x: number;
  z: number;
}

/** A line of a plan symbol, in world metres. */
export interface PlanSegment {
  from: PlanPoint;
  to: PlanPoint;
}

/** Length of each barb of the stair arrow's head, in metres. */
const STAIR_ARROW_HEAD_M = 0.22;
/** Half-angle of the arrow head. */
const STAIR_ARROW_HEAD_ANGLE = Math.PI / 6;

/**
 * The tread lines of a stair in world metres (#290): every tread edge from
 * `stairSteps`, shared nosings once, rotated and mirrored like the mesh. The
 * footprint rect the plan already draws is among them.
 */
export function stairTreadSegments(item: PlacedItem): PlanSegment[] {
  return stairTreadLines(stairPlanSymbol(item).treads).map(([from, to]) => ({
    from: { x: from[0], z: from[1] },
    to: { x: to[0], z: to[1] },
  }));
}

/** Spacing of the hatch on cut treads, in metres. */
export const STAIR_HATCH_SPACING_M = 0.12;

/**
 * The treads a stair's hole is cut over, as closed world outlines (#631).
 * Empty on the top storey, which has no slab to cut.
 */
export function stairCutTreads(item: PlacedItem, layout: Pick<RoomLayout, 'floors' | 'roof'>, floorIndex: number): PlanPoint[][] {
  const headroom = floorStairHeadroom(item, layout, floorIndex);
  if (!headroom) return [];
  const { treads } = stairPlanSymbol(item);
  return headroom.underHole.map((index) => treads[index]!.map(([x, z]) => ({ x, z })));
}

/**
 * 45° hatch lines across a convex outline, on a grid anchored at the world
 * origin, so they run on unbroken from one tread to the next.
 */
function hatchConvex(outline: readonly PlanPoint[]): PlanSegment[] {
  const along = (p: PlanPoint): number => (p.x + p.z) / Math.SQRT2;
  const heights = outline.map(along);
  const lines: PlanSegment[] = [];
  const first = Math.ceil(Math.min(...heights) / STAIR_HATCH_SPACING_M);
  const last = Math.floor(Math.max(...heights) / STAIR_HATCH_SPACING_M);
  for (let k = first; k <= last; k++) {
    const level = k * STAIR_HATCH_SPACING_M;
    const hits: PlanPoint[] = [];
    outline.forEach((a, i) => {
      const b = outline[(i + 1) % outline.length]!;
      const da = along(a) - level;
      const db = along(b) - level;
      // Half-open, so a line through a corner meets it once.
      if (da < 0 === db < 0) return;
      const t = da / (da - db);
      hits.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    });
    if (hits.length === 2) lines.push({ from: hits[0]!, to: hits[1]! });
  }
  return lines;
}

/**
 * The hatch over every cut tread on a floor (#631), one set of lines for the
 * plan, the SVG and the DXF.
 */
export function stairCutHatch(layout: Pick<RoomLayout, 'floors'>, floor: FloorLayout): PlanSegment[] {
  const index = layout.floors.findIndex((candidate) => candidate === floor || candidate.id === floor.id);
  // The floor as given: a drag repaint passes a copy with its items moved.
  const floors = index >= 0 ? layout.floors.map((candidate, i) => (i === index ? floor : candidate)) : [];
  return splitPlanItems(floor.items)
    .furniture.filter((item) => item.type === 'stairs')
    .flatMap((item) => stairCutTreads(item, { floors }, index))
    .flatMap(hatchConvex);
}

/**
 * The up-arrow of a stair symbol (#290): a shaft through the tread centres
 * from the foot of the flight — a winder's turns the fan — and two barbs at
 * the head, on the last tread. Empty for a stair with a single tread.
 */
export function stairArrow(item: PlacedItem): { shaft: PlanPoint[]; head: PlanSegment[] } {
  const shaft = stairPlanSymbol(item).walkLine.map(([x, z]) => ({ x, z }));
  const tip = shaft[shaft.length - 1];
  const prev = shaft[shaft.length - 2];
  if (!tip || !prev) return { shaft, head: [] };
  const back = Math.atan2(prev.z - tip.z, prev.x - tip.x);
  const head = [back + STAIR_ARROW_HEAD_ANGLE, back - STAIR_ARROW_HEAD_ANGLE].map((angle) => ({
    from: { x: tip.x + Math.cos(angle) * STAIR_ARROW_HEAD_M, z: tip.z + Math.sin(angle) * STAIR_ARROW_HEAD_M },
    to: tip,
  }));
  return { shaft, head };
}

/**
 * The stairwell holes in a floor's plane, as closed world outlines (#290):
 * the holes the 3D slab is cut with (`floorHoleOutlines`, #559), so a stair
 * against a wall stops at the wall and two stairs that overlap draw one
 * void, as in 3D. A hole that is exactly a stair's own outline keeps that
 * outline's corner order, so its dashes don't move. Empty for the ground
 * floor (or an index off the building), whose slab nothing cuts.
 */
export function stairwellOutlines(
  layout: Pick<RoomLayout, 'floors' | 'width' | 'height' | 'cutout'>,
  floorIndex: number
): PlanPoint[][] {
  const floorBelow = floorIndex > 0 ? layout.floors[floorIndex - 1] : undefined;
  const openings = computeFloorOpenings(floorBelow);
  if (openings.length === 0) return [];
  const own = openings.map(floorOpeningOutline);
  return floorHoleOutlines(layout.width, layout.height, openings, layout.cutout).map((hole) => {
    // Shape space is [x, -z]: back to the world, and back to the world's winding.
    const world = hole.map(([x, y]): [number, number] => [x, -y]).reverse();
    const outline = own.find((candidate) => samePoints(candidate, world)) ?? world;
    return outline.map(([x, z]) => ({ x, z }));
  });
}

/** Whether two outlines have the same corners, in any order. */
function samePoints(a: ReadonlyArray<readonly [number, number]>, b: ReadonlyArray<readonly [number, number]>): boolean {
  const near = (p: readonly [number, number], q: readonly [number, number]) => Math.abs(p[0] - q[0]) < 1e-9 && Math.abs(p[1] - q[1]) < 1e-9;
  return a.length === b.length && a.every((p) => b.some((q) => near(p, q))) && b.every((q) => a.some((p) => near(p, q)));
}

/**
 * The storey under `floorIndex`, for lining up on (#624): its interior walls
 * and its stairs' tread lines, in world metres. Empty on the ground floor.
 */
export function floorBelowUnderlay(layout: Pick<RoomLayout, 'floors'>, floorIndex: number): { walls: PlanSegment[]; stairs: PlanSegment[] } {
  const below = floorIndex > 0 ? layout.floors[floorIndex - 1] : undefined;
  if (!below) return { walls: [], stairs: [] };
  return {
    walls: (below.interiorWalls ?? []).map((wall) => ({
      from: { x: wall.x1, z: wall.z1 },
      to: { x: wall.x2, z: wall.z2 },
    })),
    stairs: splitPlanItems(below.items).furniture.filter((item) => item.type === 'stairs').flatMap(stairTreadSegments),
  };
}

/** True when the floor plan should draw this exterior wall dashed-hidden. */
export function isWallHidden(floor: FloorLayout, wall: 'north' | 'south' | 'east' | 'west'): boolean {
  return (floor.hiddenWalls ?? []).includes(wall);
}

/** An axis-aligned rectangle in world metres (x right, z down, origin at the room centre). */
export interface PlanBounds {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}

/**
 * The extent of everything the plan draws: the room rectangle unioned with
 * the rotated footprint corners of every placed item on the floor. Outdoor
 * items (trees, fences, pools) sit outside the walls, so the sheet must
 * follow them — the fixed room + margin sheet clipped them and let them
 * overprint the scale bar (#287). Wall-mounted items are left out: openings
 * are drawn as wall marks whose swing opens into the room, and their
 * footprint straddles the wall line by half its depth, which would pad every
 * sheet by 5 cm; a camera sits in the wall the same way, and one at 135° in a
 * corner poked past it and shifted the room off the sheet layout (#401). A
 * camera mounted on the outside of a wall (its centre beyond the walls)
 * does count, or it would sit on the dimension strings.
 */
export function planContentBounds(layout: RoomLayout, floor: FloorLayout, groundsWithin?: PlanBounds): PlanBounds {
  const hw = layout.width / 2;
  const hd = layout.height / 2;
  const bounds: PlanBounds = { minX: -hw, minZ: -hd, maxX: hw, maxZ: hd };
  for (const item of splitPlanItems(floor.items).furniture) {
    const outside = Math.abs(item.position.x) > hw || Math.abs(item.position.z) > hd;
    if (isWallMounted(item.type) && !outside) continue;
    for (const corner of itemWorldCorners(item)) {
      if (corner.x < bounds.minX) bounds.minX = corner.x;
      if (corner.x > bounds.maxX) bounds.maxX = corner.x;
      if (corner.z < bounds.minZ) bounds.minZ = corner.z;
      if (corner.z > bounds.maxZ) bounds.maxZ = corner.z;
    }
  }
  // Pinned dimensions (#921) are drawn content: the sheet keeps their lines and labels.
  for (const line of pinnedDimensionLines(floor)) {
    for (const point of [line.a, line.b, line.from, line.to, ...pinLabelExtent(line)]) {
      bounds.minX = Math.min(bounds.minX, point.x);
      bounds.maxX = Math.max(bounds.maxX, point.x);
      bounds.minZ = Math.min(bounds.minZ, point.z);
      bounds.maxZ = Math.max(bounds.maxZ, point.z);
    }
  }
  // A door that opens out of the room can swing past the walls (#917):
  // its arc is part of the sheet. A door opening in stays inside them.
  for (const door of splitPlanItems(floor.items).openings) {
    if (door.type !== 'door' || !door.swingOut) continue;
    const swing = doorSwingBounds(door);
    if (!swing) continue;
    bounds.minX = Math.min(bounds.minX, swing.minX);
    bounds.maxX = Math.max(bounds.maxX, swing.maxX);
    bounds.minZ = Math.min(bounds.minZ, swing.minZ);
    bounds.maxZ = Math.max(bounds.maxZ, swing.maxZ);
  }
  // Garden surfaces (#924) are on the ground floor's sheet; the on-screen fit
  // takes them only as far as `groundsWithin`, its cap.
  const isGroundFloor = layout.floors[0] === floor || layout.floors[0]?.id === floor.id;
  for (const ground of isGroundFloor ? shownGrounds(layout) : []) {
    const clip = groundsWithin ?? { minX: -Infinity, minZ: -Infinity, maxX: Infinity, maxZ: Infinity };
    bounds.minX = Math.min(bounds.minX, Math.max(clip.minX, ground.x));
    bounds.maxX = Math.max(bounds.maxX, Math.min(clip.maxX, ground.x + ground.w));
    bounds.minZ = Math.min(bounds.minZ, Math.max(clip.minZ, ground.z));
    bounds.maxZ = Math.max(bounds.maxZ, Math.min(clip.maxZ, ground.z + ground.d));
  }
  // Balconies (#1117) are part of their storey's sheet.
  for (const { rect } of shownBalconies(layout, planFloorIndex(layout.floors, floor))) {
    bounds.minX = Math.min(bounds.minX, rect.x0);
    bounds.maxX = Math.max(bounds.maxX, rect.x1);
    bounds.minZ = Math.min(bounds.minZ, rect.z0);
    bounds.maxZ = Math.max(bounds.maxZ, rect.z1);
  }
  return bounds;
}

/**
 * The union of every floor's `planContentBounds` (#405): one frame every
 * storey's sheet can share, so a whole-building export or an all-floors print
 * draws each floor at the same place and size and the sheets line up.
 */
export function buildingContentBounds(layout: RoomLayout): PlanBounds {
  const bounds: PlanBounds = {
    minX: -layout.width / 2,
    minZ: -layout.height / 2,
    maxX: layout.width / 2,
    maxZ: layout.height / 2,
  };
  for (const floor of layout.floors) {
    const floorBounds = planContentBounds(layout, floor);
    bounds.minX = Math.min(bounds.minX, floorBounds.minX);
    bounds.minZ = Math.min(bounds.minZ, floorBounds.minZ);
    bounds.maxX = Math.max(bounds.maxX, floorBounds.maxX);
    bounds.maxZ = Math.max(bounds.maxZ, floorBounds.maxZ);
  }
  return bounds;
}

/** `bounds` grown by `marginM` on every side. */
export function growBounds(bounds: PlanBounds, marginM: number): PlanBounds {
  return {
    minX: bounds.minX - marginM,
    minZ: bounds.minZ - marginM,
    maxX: bounds.maxX + marginM,
    maxZ: bounds.maxZ + marginM,
  };
}

/** A signal's rings: at a third, two thirds and the whole of its range (#559). */
export const SIGNAL_RING_COUNT = 3;

/**
 * Ring `ring` (1 = innermost) of a signal of `range` metres, times `scale`
 * (px per metre on the plan, 1 in 3D). One source for the 3D overlay and the
 * 2D plan (#559), in the order they always multiplied, so no radius moves by
 * a rounding step.
 */
export function signalRingRadius(range: number, ring: number, scale = 1): number {
  return (range * ring * scale) / SIGNAL_RING_COUNT;
}

/** A coverage disc set: three concentric rings at ⅓, ⅔ and the full range. */
export interface CoverageRings {
  kind: 'wifi' | 'cctv';
  center: PlanPoint;
  /** Inner to outer, in metres. */
  radii: [number, number, number];
}

/**
 * The Wi-Fi and CCTV signal rings the 2D view draws with `showWiFiSignals`
 * and the blueprint always draws (#134): three rings at a third, two thirds
 * and the whole of `signalRange` around each access point or CCTV unit — the
 * same predicate as canvas-2d/render.ts `drawSignalRings` (#420).
 */
export function coverageRings(items: readonly FurnitureItem[]): CoverageRings[] {
  const rings: CoverageRings[] = [];
  for (const kind of ['wifi', 'cctv'] as const) {
    for (const item of items) {
      if (!item.position || !item.signalRange) continue;
      if (!(kind === 'wifi' ? item.isWiFiAccessPoint : item.isCCTV)) continue;
      const range = item.signalRange;
      // The outer ring is the range itself, as the exports always drew it.
      rings.push({ kind, center: { ...item.position }, radii: [signalRingRadius(range, 1), signalRingRadius(range, 2), range] });
    }
  }
  return rings;
}

/**
 * A camera's field-of-view wedge in plan space: the sector of radius
 * `radius` about `apex` swept from `startAngle` to `endAngle` (radians,
 * measured in the x-right / z-down plan plane, so increasing angles turn
 * clockwise on the sheet). `full` marks a 360° camera, drawn as a disc.
 */
export interface VisionWedge {
  apex: PlanPoint;
  radius: number;
  startAngle: number;
  endAngle: number;
  full: boolean;
}

/**
 * Every security camera's vision cone, as the 2D view draws it (#134): the
 * camera faces its local +Z, world direction (sin r, cos r). Range and FOV
 * fall back to the 3D cone's defaults when the item does not carry them
 * (#401), so an imported camera has the same wedge in every view.
 */
export function visionWedges(items: readonly FurnitureItem[]): VisionWedge[] {
  const wedges: VisionWedge[] = [];
  for (const item of items) {
    if (!item.position || !item.hasVisionCone) continue;
    const radius = item.visionRange ?? DEFAULT_VISION_RANGE_M;
    const fovDeg = item.visionFov ?? DEFAULT_VISION_FOV_DEG;
    const rotation = item.rotation ?? 0;
    const centerAngle = Math.atan2(Math.cos(rotation), Math.sin(rotation));
    const half = (Math.min(fovDeg, 360) * Math.PI) / 360;
    wedges.push({
      apex: { ...item.position },
      radius,
      startAngle: centerAngle - half,
      endAngle: centerAngle + half,
      full: fovDeg >= 360,
    });
  }
  return wedges;
}

/** The point `radius` metres from `center` at plan angle `angle` (x right, z down). */
export function polarPoint(center: PlanPoint, radius: number, angle: number): PlanPoint {
  return { x: center.x + Math.cos(angle) * radius, z: center.z + Math.sin(angle) * radius };
}

/** A dimension string's measured run, in world metres, with its label. */
export interface PlanDimension {
  from: PlanPoint;
  to: PlanPoint;
  lengthM: number;
  label: string;
}

/** Interior walls shorter than this carry no dimension string — the label would not fit. */
const MIN_DIMENSIONED_WALL_M = 0.3;

/**
 * "4.00 m": two decimals, the precision the wall tools snap to; in feet and
 * inches (#725) "13' 1"", to the inch. A decimal comma in German and
 * Turkish (#1047).
 */
export function formatDimension(metres: number, unit: LengthUnit = getDisplayUnit()): string {
  if (unit === 'imperial') return formatMetres(metres, 2, unit);
  const value = Math.round(metres * 100) / 100;
  return `${localiseDecimal((Object.is(value, -0) ? 0 : value).toFixed(2))} m`;
}

/**
 * The room's overall dimensions (#424): the south edge's width and the west
 * edge's depth, measured along the footprint. Exporters offset them out into
 * the margin band beyond the plan content.
 */
export function roomDimensions(layout: Pick<RoomLayout, 'width' | 'height'>, unit: LengthUnit = getDisplayUnit()): { width: PlanDimension; depth: PlanDimension } {
  const hw = layout.width / 2;
  const hd = layout.height / 2;
  return {
    width: { from: { x: -hw, z: hd }, to: { x: hw, z: hd }, lengthM: layout.width, label: formatDimension(layout.width, unit) },
    depth: { from: { x: -hw, z: -hd }, to: { x: -hw, z: hd }, lengthM: layout.height, label: formatDimension(layout.height, unit) },
  };
}

/** An interior wall's dimension: the run plus the side it is drawn on. */
export interface WallDimension extends PlanDimension {
  /** Unit world-space normal (x right, z down) pointing to the side the dimension line and label sit on. */
  normal: PlanPoint;
  /** Metres the label slides off the wall's midpoint towards `to` (negative: towards `from`) to clear what stands there. */
  labelShiftM: number;
}

/** How far off a wall's centreline its dimension label sits, metres — for choosing a side. */
const WALL_LABEL_PROBE_M = 0.36;
/** Clearance around an item footprint a dimension label should keep, metres. */
const LABEL_CLEARANCE_M = 0.25;
/** Half the printed length of a label such as "5.00 m", metres: how near a wall's end its centre may slide. */
const WALL_LABEL_HALF_WIDTH_M = 0.35;
/** How far a crowded label moves along its wall per try, metres. */
const WALL_LABEL_SHIFT_STEP_M = 0.25;
/** The most tries a crowded label slides each way (4 m), so a dense floor's exports stay quick (#1187). */
const WALL_LABEL_MAX_SHIFT_STEPS = 16;
/**
 * Label-to-wall checks one floor may spend on sliding labels (#1187): past
 * it a crowded label stays where it is, so a pathological floor (a thousand
 * walls through one point) still exports in a moment.
 */
const WALL_LABEL_SLIDE_BUDGET = 2_000_000;
/**
 * How near another wall's centreline a label's run may come, metres (#1187):
 * half the wall's band and half a 10 px label at the default 50 px/m.
 */
const WALL_LABEL_WALL_CLEARANCE_M = INTERIOR_WALL_THICKNESS / 2 + 0.1;

/** Distance from `p` to the segment `a`–`b`. */
function pointSegmentDistance(p: PlanPoint, a: PlanPoint, b: PlanPoint): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const lengthSquared = dx * dx + dz * dz;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / lengthSquared));
  return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t));
}

/** Distance between the segments `a`–`b` and `c`–`d`: 0 when they cross. */
function segmentDistance(a: PlanPoint, b: PlanPoint, c: PlanPoint, d: PlanPoint): number {
  const cross = (o: PlanPoint, p: PlanPoint, q: PlanPoint) => (p.x - o.x) * (q.z - o.z) - (p.z - o.z) * (q.x - o.x);
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return 0;
  return Math.min(pointSegmentDistance(a, c, d), pointSegmentDistance(b, c, d), pointSegmentDistance(c, a, b), pointSegmentDistance(d, a, b));
}

/**
 * The bounding box of a door's swing: its leaves' squares on the side it
 * opens to (#592, #917); null for a door with no swing (#922).
 */
function doorSwingBounds(door: PlacedItem): PlanBounds | null {
  const swings = doorSwings(door);
  if (swings.length === 0) return null;
  const corners = swings.flatMap(({ hinge, strike, leafTip }) => [
    hinge,
    strike,
    leafTip,
    { x: strike.x + leafTip.x - hinge.x, z: strike.z + leafTip.z - hinge.z },
  ]);
  return {
    minX: Math.min(...corners.map((c) => c.x)),
    maxX: Math.max(...corners.map((c) => c.x)),
    minZ: Math.min(...corners.map((c) => c.z)),
    maxZ: Math.max(...corners.map((c) => c.z)),
  };
}

/** The nearest clear spot along a wall, within `reach` of its middle, trying the preferred side first. */
function clearLabelSpot(blocked: (side: number, shift: number) => boolean, preferred: number, reach: number): { side: number; shift: number } | null {
  const last = Math.min(reach, WALL_LABEL_MAX_SHIFT_STEPS * WALL_LABEL_SHIFT_STEP_M);
  for (let step = WALL_LABEL_SHIFT_STEP_M; step <= last; step += WALL_LABEL_SHIFT_STEP_M) {
    for (const shift of [step, -step]) {
      for (const side of [preferred, -preferred]) {
        if (!blocked(side, shift)) return { side, shift };
      }
    }
  }
  return null;
}

/**
 * One dimension per interior wall at least `MIN_DIMENSIONED_WALL_M` long
 * (#424), each on one side of the wall in world space so the SVG and the DXF
 * agree: the wall's left-hand normal (x right, z down) unless the label
 * there would land on more item footprints, door swings (#592) and other
 * walls (#1187) than on the other side; with the `building` given, a label
 * outside its footprint or on a shell wall counts as crowded too. When both
 * sides are crowded the label slides along the wall to the nearest clear
 * spot, and stays at the middle if there is none.
 */
export function interiorWallDimensions(
  floor: Pick<FloorLayout, 'interiorWalls' | 'items'>,
  unit: LengthUnit = getDisplayUnit(),
  building?: FootprintBuilding
): WallDimension[] {
  const { openings, furniture } = splitPlanItems(floor.items);
  const footprints = [
    ...furniture.map((item) => {
      const corners = itemWorldCorners(item);
      return {
        minX: Math.min(...corners.map((c) => c.x)),
        maxX: Math.max(...corners.map((c) => c.x)),
        minZ: Math.min(...corners.map((c) => c.z)),
        maxZ: Math.max(...corners.map((c) => c.z)),
      };
    }),
    ...openings.flatMap((item) => (item.type === 'door' ? (doorSwingBounds(item) ?? []) : [])),
  ].map((b) => growBounds(b, LABEL_CLEARANCE_M));
  const dims: WallDimension[] = [];
  const walls = floor.interiorWalls ?? [];
  // What a label must keep clear of besides items (#1187): the other interior
  // walls and, given the building, its shell walls.
  const outline = building ? footprintOutline(building) : [];
  const obstacles = [
    ...walls.map((wall) => ({ wall, a: { x: wall.x1, z: wall.z1 }, b: { x: wall.x2, z: wall.z2 } })),
    ...outline.map((a, i) => ({ wall: null, a, b: outline[(i + 1) % outline.length]! })),
  ].map((o) => ({ ...o, box: growBounds({ minX: Math.min(o.a.x, o.b.x), maxX: Math.max(o.a.x, o.b.x), minZ: Math.min(o.a.z, o.b.z), maxZ: Math.max(o.a.z, o.b.z) }, WALL_LABEL_WALL_CLEARANCE_M) }));
  const overlaps = (a: PlanBounds, b: PlanBounds) => a.minX <= b.maxX && b.minX <= a.maxX && a.minZ <= b.maxZ && b.minZ <= a.maxZ;
  let wallChecks = 0;
  for (const wall of walls) {
    const lengthM = Math.hypot(wall.x2 - wall.x1, wall.z2 - wall.z1);
    if (lengthM < MIN_DIMENSIONED_WALL_M) continue;
    // Only obstacles near this wall can meet its label: it stays within the wall's run and the probe's offset.
    const reachBox = growBounds(
      { minX: Math.min(wall.x1, wall.x2), maxX: Math.max(wall.x1, wall.x2), minZ: Math.min(wall.z1, wall.z2), maxZ: Math.max(wall.z1, wall.z2) },
      WALL_LABEL_PROBE_M + WALL_LABEL_HALF_WIDTH_M
    );
    const near = obstacles.filter((o) => o.wall !== wall && overlaps(o.box, reachBox));
    const along = { x: (wall.x2 - wall.x1) / lengthM, z: (wall.z2 - wall.z1) / lengthM };
    const left = { x: -along.z, z: along.x };
    const mid = { x: (wall.x1 + wall.x2) / 2, z: (wall.z1 + wall.z2) / 2 };
    // How many footprints and walls the label would touch, end to end, off
    // this side of the wall; with `first`, only whether it touches any.
    const probe = (side: number, shift = 0, first = false): number => {
      const centre = {
        x: mid.x + left.x * WALL_LABEL_PROBE_M * side + along.x * shift,
        z: mid.z + left.z * WALL_LABEL_PROBE_M * side + along.z * shift,
      };
      // Outside the building (#1187): past a shell wall is no place for the label.
      let hits = building && !isInsideBuilding(building, centre.x, centre.z) ? 1 : 0;
      if (first && hits > 0) return hits;
      const span = [-WALL_LABEL_HALF_WIDTH_M, 0, WALL_LABEL_HALF_WIDTH_M].map((t) => ({ x: centre.x + along.x * t, z: centre.z + along.z * t }));
      for (const b of footprints) {
        if (!span.some((p) => p.x >= b.minX && p.x <= b.maxX && p.z >= b.minZ && p.z <= b.maxZ)) continue;
        hits += 1;
        if (first) return hits;
      }
      // Other walls (#1187): a half wall teeing in no longer splits the room, and its pale band ran under the label.
      const spanBox = {
        minX: Math.min(span[0]!.x, span[2]!.x),
        maxX: Math.max(span[0]!.x, span[2]!.x),
        minZ: Math.min(span[0]!.z, span[2]!.z),
        maxZ: Math.max(span[0]!.z, span[2]!.z),
      };
      for (const o of near) {
        if (!overlaps(o.box, spanBox)) continue;
        wallChecks += 1;
        if (segmentDistance(span[0]!, span[2]!, o.a, o.b) >= WALL_LABEL_WALL_CLEARANCE_M) continue;
        hits += 1;
        if (first) return hits;
      }
      return hits;
    };
    const preferred = probe(-1) < probe(1) ? -1 : 1;
    const blocked = (side: number, shift: number) => wallChecks > WALL_LABEL_SLIDE_BUDGET || probe(side, shift, true) > 0;
    const slid = blocked(preferred, 0) ? clearLabelSpot(blocked, preferred, lengthM / 2 - WALL_LABEL_HALF_WIDTH_M) : null;
    const sign = slid?.side ?? preferred;
    dims.push({
      from: { x: wall.x1, z: wall.z1 },
      to: { x: wall.x2, z: wall.z2 },
      lengthM,
      label: formatDimension(lengthM, unit),
      normal: { x: left.x * sign + 0, z: left.z * sign + 0 },
      labelShiftM: slid?.shift ?? 0,
    });
  }
  return dims;
}

// -- Pinned dimensions (#921) -------------------------------------------------

/** A dimension pinned with the measure tool, as every plan and export draws it. */
export interface PinnedDimensionLine extends PlanDimension {
  id: string;
  /** The measured points; `from`/`to` are the drawn line, `offset` off them, with extension lines back. */
  a: PlanPoint;
  b: PlanPoint;
  /** Unit world-space normal (x right, z down) to the side the label sits on. */
  normal: PlanPoint;
}

/** How far off its line a pinned dimension's label reaches, metres: for the sheet's bounds. */
const PIN_LABEL_REACH_M = 0.3;

/** The ends of a pin's label, roughly, in world metres (#921). */
function pinLabelExtent(line: PinnedDimensionLine): PlanPoint[] {
  const mid = { x: (line.from.x + line.to.x) / 2 + line.normal.x * PIN_LABEL_REACH_M, z: (line.from.z + line.to.z) / 2 + line.normal.z * PIN_LABEL_REACH_M };
  const along = { x: -line.normal.z, z: line.normal.x };
  return [-1, 1].map((side) => ({ x: mid.x + along.x * WALL_LABEL_HALF_WIDTH_M * side, z: mid.z + along.z * WALL_LABEL_HALF_WIDTH_M * side }));
}

/**
 * The floor without its pinned dimensions: an export with its dimensions
 * switched off neither draws them nor frames the sheet for them (#921).
 */
export function withoutPinnedDimensions(floor: FloorLayout): FloorLayout {
  if (!floor.dimensions) return floor;
  const { dimensions: _off, ...rest } = floor;
  return rest;
}

/** `layout` with no storey's pinned dimensions (`withoutPinnedDimensions`). */
export function layoutWithoutPinnedDimensions(layout: RoomLayout): RoomLayout {
  return layout.floors.some((floor) => floor.dimensions) ? { ...layout, floors: layout.floors.map(withoutPinnedDimensions) } : layout;
}

/**
 * The storey's pinned dimensions (#921), one helper for the plan, the
 * blueprint, the SVG (and so the print) and the DXF. The line runs `offset`
 * off the points along a→b's left-hand normal; the label sits on the side
 * the line moved to, or, with no offset, above a level line and left of an
 * upright one, so it reads from the bottom or the right of the sheet.
 */
export function pinnedDimensionLines(floor: Pick<FloorLayout, 'dimensions'>, unit: LengthUnit = getDisplayUnit()): PinnedDimensionLine[] {
  const lines: PinnedDimensionLine[] = [];
  for (const { id, a, b, offset = 0 } of floor.dimensions ?? []) {
    const lengthM = Math.hypot(b.x - a.x, b.z - a.z);
    if (!(lengthM > 0)) continue;
    const left = { x: -(b.z - a.z) / lengthM, z: (b.x - a.x) / lengthM };
    const up = left.z < -1e-9 || (Math.abs(left.z) <= 1e-9 && left.x < 0) ? 1 : -1;
    const side = offset > 0 ? 1 : offset < 0 ? -1 : up;
    lines.push({
      id,
      a: { x: a.x, z: a.z },
      b: { x: b.x, z: b.z },
      from: { x: a.x + left.x * offset, z: a.z + left.z * offset },
      to: { x: b.x + left.x * offset, z: b.z + left.z * offset },
      lengthM,
      label: formatDimension(lengthM, unit),
      normal: { x: left.x * side + 0, z: left.z * side + 0 },
    });
  }
  return lines;
}

/** One run of an opening chain: wall-to-opening, opening width or opening-to-opening. */
export interface ChainSegment extends PlanDimension {
  /** 0 beside the line; each row above is one further out, to clear the label before it. */
  labelRow: number;
}

/** The chained dimension along one exterior wall (#630), measured on the wall line. */
export interface OpeningChain {
  wall: WallId;
  /** Unit world-space normal (x right, z down) pointing away from the room. */
  outward: PlanPoint;
  segments: ChainSegment[];
}

/** An opening further than this off a wall line is not in that wall, metres. */
const CHAIN_WALL_TOLERANCE_M = 0.1;
/** Runs shorter than this are not drawn: two stations a builder would call the same. */
const CHAIN_MIN_RUN_M = 0.005;
/** Centre to centre of two labels such as "0.90 m" on one row, metres: at the 50 px/m default and the DXF's text height. */
const CHAIN_LABEL_SPACING_M = 0.72;

/**
 * Where each exterior opening sits along its wall (#630): one chain per wall
 * with an opening, corner to corner, so the runs add up to the wall — corner
 * to opening, the opening's width, opening to opening. The recessed entrance
 * is a break in the north wall like any other, and a door in its back wall is
 * not on the exterior line. An opening wholly past a corner measures nothing.
 * Interior walls carry no chain. Each label takes the first row where it
 * stands `labelSpacingM` clear of the label before it.
 */
const CHAIN_WALL_ORDER: readonly ShellWallId[] = ['north', 'east', 'south', 'west', 'notch-x', 'notch-z'];
const SIDE_OUTWARD: Record<WallId, PlanPoint> = {
  north: { x: 0, z: -1 },
  east: { x: 1, z: 0 },
  south: { x: 0, z: 1 },
  west: { x: -1, z: 0 },
};

export function wallOpeningDimensions(layout: RoomLayout, floor: FloorLayout, labelSpacingM = CHAIN_LABEL_SPACING_M, unit: LengthUnit = getDisplayUnit()): OpeningChain[] {
  const spans = new Map<ShellWallId, Array<[number, number]>>();
  const shell = shellWalls(layout);
  for (const item of splitPlanItems(floor.items).openings) {
    const { along } = openingAxes(item);
    const horizontal = Math.abs(along.x) >= Math.abs(along.z);
    // The wall of that direction whose line the opening stands on, an L's two new ones included.
    const wall = shell.find(({ x1, z1, x2, z2 }) => {
      if (horizontal !== (z1 === z2)) return false;
      const offWall = horizontal ? Math.abs(item.position.z - z1) : Math.abs(item.position.x - x1);
      const at = horizontal ? item.position.x : item.position.z;
      const [low, high] = horizontal ? [x1, x2] : [z1, z2];
      return offWall <= CHAIN_WALL_TOLERANCE_M && at + item.width / 2 > low && at - item.width / 2 < high;
    });
    if (!wall) continue;
    const centre = horizontal ? item.position.x - wall.x1 : item.position.z - wall.z1;
    spans.set(wall.id, [...(spans.get(wall.id) ?? []), [centre - item.width / 2, centre + item.width / 2]]);
  }
  const recess = entrancePlanOutline(layout, planFloorIndex(layout.floors, floor));
  if (recess) {
    const start = shell[0]!.x1;
    spans.set('north', [...(spans.get('north') ?? []), [recess.x0 - start, recess.x1 - start]]);
  }

  const chains: OpeningChain[] = [];
  for (const id of CHAIN_WALL_ORDER) {
    const shellWall = shell.find((candidate) => candidate.id === id);
    const wallSpans = spans.get(id);
    if (!shellWall || !wallSpans) continue;
    const wall = shellWall.side;
    const outward = SIDE_OUTWARD[wall];
    const start: PlanPoint = { x: shellWall.x1, z: shellWall.z1 };
    const along: PlanPoint = shellWall.z1 === shellWall.z2 ? { x: 1, z: 0 } : { x: 0, z: 1 };
    const length = shellWallSpan(shellWall).length;
    const stations = chainStations(wallSpans, length);
    const at = (t: number): PlanPoint => ({ x: start.x + along.x * t, z: start.z + along.z * t });
    const segments: ChainSegment[] = [];
    // The centre of the last label on each row.
    const rows: number[] = [];
    for (let i = 0; i + 1 < stations.length; i++) {
      const lengthM = stations[i + 1]! - stations[i]!;
      const centre = stations[i]! + lengthM / 2;
      const free = rows.findIndex((last) => centre - last >= labelSpacingM);
      const labelRow = free === -1 ? rows.length : free;
      rows[labelRow] = centre;
      segments.push({ from: at(stations[i]!), to: at(stations[i + 1]!), lengthM, label: formatDimension(lengthM, unit), labelRow });
    }
    chains.push({ wall, outward, segments });
  }
  return chains;
}

/** The chain's stops along a wall, ascending from corner to corner: each span's ends, clamped to the wall. */
function chainStations(spans: ReadonlyArray<readonly [number, number]>, length: number): number[] {
  const stations = [0];
  const stop = (t: number): void => {
    const clamped = Math.min(length, Math.max(stations[stations.length - 1]!, t));
    if (clamped - stations[stations.length - 1]! >= CHAIN_MIN_RUN_M) stations.push(clamped);
  };
  for (const [from, to] of [...spans].sort((a, b) => a[0] - b[0])) {
    stop(from);
    stop(to);
  }
  // Always the corner: a stop a hair short of it gives way, so the runs add up to the wall.
  if (stations.length > 1 && length - stations[stations.length - 1]! < CHAIN_MIN_RUN_M) stations.pop();
  stations.push(length);
  return stations;
}

/**
 * How far coverage may carry the sheet past the plan content by default,
 * metres (#420): enough to show an outward camera covering the garden or the
 * street, not so far that a 30 m lens shrinks the house to a dot.
 */
export const COVERAGE_MARGIN_M = 5;

/** How the coverage layer frames the sheet. */
export type CoverageMode = 'off' | 'capped' | 'full';

/** The tightest rectangle around everything the coverage layer draws, or null when it draws nothing. */
export function coverageExtents(items: readonly FurnitureItem[]): PlanBounds | null {
  let bounds: PlanBounds | null = null;
  const add = (p: PlanPoint): void => {
    bounds = bounds
      ? { minX: Math.min(bounds.minX, p.x), minZ: Math.min(bounds.minZ, p.z), maxX: Math.max(bounds.maxX, p.x), maxZ: Math.max(bounds.maxZ, p.z) }
      : { minX: p.x, minZ: p.z, maxX: p.x, maxZ: p.z };
  };
  for (const { center, radii } of coverageRings(items)) {
    for (const angle of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) add(polarPoint(center, radii[2], angle));
  }
  for (const wedge of visionWedges(items)) {
    add(wedge.apex);
    const sweep = wedge.full ? 2 * Math.PI : wedge.endAngle - wedge.startAngle;
    add(polarPoint(wedge.apex, wedge.radius, wedge.startAngle));
    add(polarPoint(wedge.apex, wedge.radius, wedge.startAngle + sweep));
    for (let k = 0; k < 4; k++) {
      const axis = (k * Math.PI) / 2;
      if (normalizeRad(axis - wedge.startAngle) <= sweep) add(polarPoint(wedge.apex, wedge.radius, axis));
    }
  }
  return bounds;
}

/**
 * The rectangle a floor's sheet frames (#420): the plan content, grown to
 * take in the coverage layer — by at most `COVERAGE_MARGIN_M` past the
 * content when `capped`, all of it when `full`. The SVG clips its coverage
 * to this rectangle and the DXF trims its rings and wedges to it, so the two
 * formats show the same coverage.
 */
export function planFrameBounds(layout: RoomLayout, floor: FloorLayout, coverage: CoverageMode = 'capped'): PlanBounds {
  const content = planContentBounds(layout, floor);
  if (coverage === 'off') return content;
  const reach = coverageExtents(floor.items);
  if (!reach) return content;
  const cap = coverage === 'full' ? null : growBounds(content, COVERAGE_MARGIN_M);
  const union = unionBounds([content, reach]);
  return cap ? intersectBounds(union, cap) : union;
}

/**
 * The union of every floor's `planFrameBounds` (#405): the frame a
 * whole-building SVG or an every-floor print gives each storey's sheet, so
 * the rooms sit at the same place on every sheet.
 */
export function buildingFrameBounds(layout: RoomLayout, coverage: CoverageMode = 'capped'): PlanBounds {
  if (layout.floors.length === 0) return growBounds({ minX: -layout.width / 2, minZ: -layout.height / 2, maxX: layout.width / 2, maxZ: layout.height / 2 }, 0);
  return unionBounds(layout.floors.map((floor) => planFrameBounds(layout, floor, coverage)));
}

/** The smallest rectangle containing every one of `all` (at least one). */
export function unionBounds(all: readonly PlanBounds[]): PlanBounds {
  return all.reduce((acc, b) => ({
    minX: Math.min(acc.minX, b.minX),
    minZ: Math.min(acc.minZ, b.minZ),
    maxX: Math.max(acc.maxX, b.maxX),
    maxZ: Math.max(acc.maxZ, b.maxZ),
  }));
}

function intersectBounds(a: PlanBounds, b: PlanBounds): PlanBounds {
  return { minX: Math.max(a.minX, b.minX), minZ: Math.max(a.minZ, b.minZ), maxX: Math.min(a.maxX, b.maxX), maxZ: Math.min(a.maxZ, b.maxZ) };
}

function normalizeRad(angle: number): number {
  const turn = 2 * Math.PI;
  return ((angle % turn) + turn) % turn;
}

const CLIP_EPS = 1e-9;

function insideBounds(p: PlanPoint, rect: PlanBounds): boolean {
  return p.x >= rect.minX - 1e-7 && p.x <= rect.maxX + 1e-7 && p.z >= rect.minZ - 1e-7 && p.z <= rect.maxZ + 1e-7;
}

/** The part of segment a→b inside `rect` (Liang–Barsky), or null when none is. */
export function clipSegment(a: PlanPoint, b: PlanPoint, rect: PlanBounds): PlanSegment | null {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  let t0 = 0;
  let t1 = 1;
  const edges: Array<[number, number]> = [
    [-dx, a.x - rect.minX],
    [dx, rect.maxX - a.x],
    [-dz, a.z - rect.minZ],
    [dz, rect.maxZ - a.z],
  ];
  for (const [p, q] of edges) {
    if (Math.abs(p) < CLIP_EPS) {
      if (q < 0) return null;
      continue;
    }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return null;
  }
  // A segment that only touches the rectangle (or has no length) draws nothing.
  if ((t1 - t0) * Math.hypot(dx, dz) < 1e-9) return null;
  return { from: { x: a.x + dx * t0, z: a.z + dz * t0 }, to: { x: a.x + dx * t1, z: a.z + dz * t1 } };
}

/**
 * The pieces of the arc about `center` from `start` sweeping `sweep` radians
 * (plan angles, increasing clockwise on the sheet) that lie inside `rect`,
 * as [from, to] angle pairs with from < to. A whole circle inside the
 * rectangle comes back as one piece spanning the full sweep.
 */
export function clipArc(center: PlanPoint, radius: number, start: number, sweep: number, rect: PlanBounds): Array<[number, number]> {
  const cuts: number[] = [0, sweep];
  const crossX = (x: number): void => {
    const c = (x - center.x) / radius;
    if (Math.abs(c) > 1) return;
    const a = Math.acos(c);
    for (const angle of [a, -a]) cuts.push(normalizeRad(angle - start));
  };
  const crossZ = (z: number): void => {
    const s = (z - center.z) / radius;
    if (Math.abs(s) > 1) return;
    const a = Math.asin(s);
    for (const angle of [a, Math.PI - a]) cuts.push(normalizeRad(angle - start));
  };
  crossX(rect.minX);
  crossX(rect.maxX);
  crossZ(rect.minZ);
  crossZ(rect.maxZ);
  const sorted = [...new Set(cuts.filter((t) => t >= 0 && t <= sweep))].sort((p, q) => p - q);
  const pieces: Array<[number, number]> = [];
  for (let i = 0; i + 1 < sorted.length; i++) {
    const t0 = sorted[i]!;
    const t1 = sorted[i + 1]!;
    if (t1 - t0 < 1e-9) continue;
    if (!insideBounds(polarPoint(center, radius, start + (t0 + t1) / 2), rect)) continue;
    const last = pieces[pieces.length - 1];
    if (last && Math.abs(last[1] - (start + t0)) < 1e-9) last[1] = start + t1;
    else pieces.push([start + t0, start + t1]);
  }
  // A whole circle cut open: the piece ending at the start angle carries on
  // into the one beginning there.
  const first = pieces[0];
  const last = pieces[pieces.length - 1];
  if (sweep >= 2 * Math.PI - 1e-9 && pieces.length > 1 && first && last && Math.abs(first[0] - start) < 1e-9 && Math.abs(last[1] - (start + sweep)) < 1e-9) {
    pieces.pop();
    first[0] = last[0] - sweep;
  }
  return pieces;
}

/** One line of the item schedule: identical placed items counted together. */
export interface ScheduleRow {
  name: string;
  type: string;
  width: number;
  depth: number;
  height: number;
  count: number;
  /** Price of one item (0 when it has none). */
  unitPrice: number;
  /** `unitPrice × count`. */
  totalPrice: number;
}

/**
 * A schedule row's W × D × H in metres, always to the centimetre, as the CSV
 * writes them (#596); in feet and inches (#725) each to the inch, unspaced
 * ("3'11" × 2'0" × 2'7"") so the column keeps its width.
 */
export function scheduleSizeText(row: Pick<ScheduleRow, 'width' | 'depth' | 'height'>, unit: LengthUnit = getDisplayUnit()): string {
  if (unit === 'imperial') return [row.width, row.depth, row.height].map((value) => formatMetres(value, 2, unit).replace(' ', '')).join(' × ');
  return [row.width, row.depth, row.height].map((value) => localiseDecimal(value.toFixed(2))).join(' × ');
}

/** The schedule's size heading: the metric figures are bare, so it names the unit. In the current language (#1047). */
export function scheduleSizeHeading(unit: LengthUnit = getDisplayUnit()): string {
  return unit === 'imperial' ? t('exports.scheduleSizeImperial') : t('exports.scheduleSizeMetric');
}

/**
 * The schedule as a sheet shows it (#1047): catalogue names in the current
 * language (a player's own name as it is), sorted by the name shown. In
 * English, `rows` unchanged.
 */
export function shownSchedule(rows: readonly ScheduleRow[]): ScheduleRow[] {
  return rows
    .map((row) => ({ ...row, name: itemLabel(row) }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.type.localeCompare(b.type));
}

/**
 * The floor's item schedule (#424): every placed item, grouped by name,
 * type, size and price, sorted by name — a parts list for the builder or the
 * furniture shop. Unplaced (tray) items are not on the plan, so not listed.
 */
export function itemSchedule(items: readonly FurnitureItem[]): ScheduleRow[] {
  const rows = new Map<string, ScheduleRow>();
  for (const item of items) {
    if (!item.position) continue;
    const unitPrice = item.price ?? 0;
    const key = JSON.stringify([item.name, item.type, item.width, item.depth, item.height, unitPrice]);
    const row = rows.get(key);
    if (row) {
      row.count += 1;
      row.totalPrice += unitPrice;
    } else {
      rows.set(key, {
        name: item.name,
        type: item.type,
        width: item.width,
        depth: item.depth,
        height: item.height,
        count: 1,
        unitPrice,
        totalPrice: unitPrice,
      });
    }
  }
  return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name) || a.type.localeCompare(b.type));
}

