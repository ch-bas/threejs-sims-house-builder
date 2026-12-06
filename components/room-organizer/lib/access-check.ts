/**
 * The access check (#1107): a guideline for getting about the house in a
 * wheelchair, never a compliance check and never a collision. Pure; the
 * "Check access" panel lists what it finds and the editor's plan marks it
 * in the soft-warning style of the door swings (#917).
 *
 * A storey is rasterised into a clearance grid: for every cell, how far it
 * is to the nearest obstacle, capped at a metre. The obstacles are the ones
 * the walkers' grid (`lib/npc-path`) is built from: furniture and partitions
 * with their door gaps (`buildWalkColliders`), the stairs, the porch and the
 * stairwell holes, and the shell's outline. A second field measures the
 * structure alone, every doorway shut, and keeps each cell's nearest point
 * on it. From the grid:
 *
 * - a corridor is a narrow, long room with two doors or more. Its spine is
 *   where the nearest walls lie on opposite sides (a room's corners are
 *   not); along the spine, the narrowest wall-to-wall width, and the widest
 *   gap furniture leaves across it at its narrowest;
 * - every other room's largest free circle is its turning circle;
 * - the step-free route is a breadth-first search from inside the front door
 *   over the cells a wheelchair fits (the walker grid inflated by the
 *   chair's radius) to a room with a bedroom's, a bathroom's and a
 *   kitchen's fixtures.
 *
 * What doesn't depend on the rule set (the grid, the rooms, the widths, the
 * route) is worked out once per storey and kept with the layout object.
 *
 * Doors are measured from their style: the clear width a hinged leaf leaves
 * open, a sliding door's open part, an archway's whole opening.
 *
 * Rooms come from `floorRooms`, so a storey past the 120-wall cut-off gets
 * no room checks, as it gets no room detection.
 */
import { ACCESS_RULES, type AccessRuleSetId, type AccessRules } from './access-rules';
import { floorKeepOut, type KeepOutBuilding } from './floor-keep-out';
import { footprintOutline, isInsideBuilding } from './footprint';
import { isKitchenRoom } from './kitchen-triangle';
import { DOOR_FRAME, doorStyle, doorWalkNarrowed, doorWalkSpan, hasDoorSwing, hasDoubleLeaves, sidelightLeafWidth } from './opening-style';
import { floorRooms, hasTooManyWalls, type DetectedRoom } from './room-detect';
import { classifyRoom, roomHolds, type RoomType } from './room-score';
import { storeyHeight } from './storeys';
import { ENTRANCE_DOOR_ID } from './street';
import { boxCollider, buildWalkColliders, exteriorDoorWall, type WalkCollider } from './walk-collision';
import { itemsInZone, regionShape, zoneContains, type ZoneShape } from './zones';
import type { FloorLayout, FurnitureItem, RoomLayout, Vec2, WallId } from './types';

/** Half a wheelchair's width with a little to spare: the route keeps this far from everything. */
export const CHAIR_RADIUS = 0.35;
/** A hinged leaf, standing open, takes this much of its opening (leaf and stop). */
export const LEAF_THICKNESS = 0.03;
/** Clearance is counted up to this far (m): more than any rule needs. */
const CLEAR_CAP = 1;
/** The grid's finest cell (m). */
const FINE_CELL = 0.05;
/** The most cells a storey's grid may hold: a bigger storey gets coarser cells. */
const MAX_CELLS = 160_000;
/** A hung piece whose underside is this high (m) or higher is passed under (a wall cupboard). */
const KNEE_CLEARANCE = 0.7;
/** A room this narrow wall to wall (m), and long for its width, is a corridor. */
const CORRIDOR_MAX_WIDTH = 1.8;
/** A corridor is at least this many times as long as it is wide. */
const CORRIDOR_ELONGATION = 1.5;
/** A corridor leads somewhere: it has at least this many doors (a dead end with one door is a room). */
const CORRIDOR_MIN_DOORS = 2;
/**
 * Two cells side by side are on a corridor's spine when the ways to their
 * nearest walls open wider than this (cosine; about 134°): opposite walls
 * do, a room's corner (90°) doesn't.
 */
const SPINE_COS = -0.7;
/** A door opens into a room when a point this far (m) to either side of it lies in the room. */
const DOOR_PROBE = 0.25;
/** Furniture narrows a corridor when it takes more than this (m) off the width the walls leave. */
const PINCH_MARGIN = 0.02;
/** Rooms smaller than this (m²) are cupboards: no turning circle is asked of them. */
const MIN_TURNING_ROOM_AREA = 2;
/** The turning circle is found to a quarter of a cell round the best cell. */
const REFINE_STEPS = 4;
/** How far in from a front door the route starts (m), and how far round it a free spot is looked for. */
const ENTRY_STEP = 0.5;
const ENTRY_SEARCH = 0.8;
/** Points a drawn route keeps at most. */
const MAX_ROUTE_POINTS = 240;
const EPSILON = 1e-6;

/** The rooms the step-free route must reach on the entrance storey. */
export const ROUTE_TARGETS = ['bedroom', 'bathroom', 'kitchen'] as const satisfies readonly RoomType[];
export type RouteTarget = (typeof ROUTE_TARGETS)[number];

/** What the plan marks for a finding. */
export type AccessMark =
  | { kind: 'span'; a: Vec2; b: Vec2 }
  | { kind: 'circle'; x: number; z: number; r: number; need: number }
  | { kind: 'point'; x: number; z: number };

export type AccessFinding =
  /** A door narrower than the rule. */
  | { id: string; kind: 'door'; itemId: string; width: number; need: number; at: Vec2; mark: AccessMark }
  /**
   * A corridor narrower than the rule: by its walls, or where furniture
   * pinches it. `approx` when the width is within a grid cell of the rule.
   */
  | { id: string; kind: 'corridor'; width: number; need: number; cause: 'walls' | 'furniture'; approx: boolean; at: Vec2; mark: AccessMark }
  /** A room without a free turning circle: too small even empty, or furniture in the way. */
  | { id: string; kind: 'turning'; room: RoomType | null; width: number; need: number; cause: 'size' | 'furniture'; approx: boolean; at: Vec2; mark: AccessMark }
  /** No room of the kind on the entrance storey. */
  | { id: string; kind: 'routeMissing'; room: RouteTarget; at: null; mark: null }
  /** A room of the kind, but no step-free way to it from the front door. */
  | { id: string; kind: 'routeBlocked'; room: RouteTarget; at: Vec2; mark: AccessMark }
  /** No door into the entrance storey from outside. */
  | { id: string; kind: 'noEntrance'; at: null; mark: null }
  /** The front door, but no room for a wheelchair just inside it. */
  | { id: string; kind: 'entranceBlocked'; itemId: string; at: Vec2; mark: AccessMark };

export type AccessFindingKind = AccessFinding['kind'];

/** A step-free route found, from inside the front door to a room. */
export interface AccessRoute {
  room: RouteTarget;
  points: Vec2[];
}

export interface AccessReport {
  rules: AccessRules;
  floorIndex: number;
  /** The storey the front door is on: the route is checked there only. */
  entranceFloorIndex: number;
  findings: AccessFinding[];
  routes: AccessRoute[];
  /** What was measured and passed, for the panel's summary. */
  doorsChecked: number;
  roomsChecked: number;
  corridorsChecked: number;
  /** Past the 120-wall cut-off: no room checks on this storey. */
  roomsCapped: boolean;
}

/** The clear width a door leaves to pass through, in metres (its style decides). */
export function doorClearWidth(door: Pick<FurnitureItem, 'type' | 'openingStyle' | 'width' | 'mirrored'>): number {
  const inner = Math.max(0, door.width - 2 * DOOR_FRAME);
  const style = doorStyle(door);
  if (style === 'sidelights') return Math.max(0, sidelightLeafWidth(door.width) - LEAF_THICKNESS);
  if (doorWalkNarrowed(door)) {
    const [from, to] = doorWalkSpan(door);
    return Math.max(0, to - from);
  }
  if (hasDoorSwing(door)) return Math.max(0, inner - (hasDoubleLeaves(door) ? 2 : 1) * LEAF_THICKNESS);
  return inner;
}

/** The clear stretch of a door along its wall, in world metres: what the plan marks. */
function doorClearSpan(door: FurnitureItem & { position: Vec2 }): { a: Vec2; b: Vec2 } {
  const width = doorClearWidth(door);
  const [from, to] = doorWalkNarrowed(door) && doorStyle(door) !== 'sidelights' ? doorWalkSpan(door) : [-width / 2, width / 2];
  const middle = (from + to) / 2;
  const r = door.rotation ?? 0;
  // The door's local +X in plan.
  const ax = Math.cos(r);
  const az = -Math.sin(r);
  const at = (s: number): Vec2 => ({ x: door.position.x + ax * (middle + s), z: door.position.z + az * (middle + s) });
  return { a: at(-width / 2), b: at(width / 2) };
}

/** The storey the front door is on: the porch's, else the lowest storey with a door in its shell. */
export function entranceStorey(layout: Pick<RoomLayout, 'floors' | 'width' | 'height' | 'cutout'>): number {
  const porch = layout.floors.findIndex((floor) => floor.items.some((item) => item.id === ENTRANCE_DOOR_ID));
  if (porch >= 0) return porch;
  const withDoor = layout.floors.findIndex((floor) =>
    floor.items.some((item) => exteriorDoorWall(item, floor.interiorWalls ?? [], layout.width, layout.height, layout.cutout) !== null)
  );
  return withDoor >= 0 ? withDoor : 0;
}

/** Inward normals of the shell's sides; the porch's door looks into the house (+z) too. */
const INWARD: Readonly<Record<WallId, Vec2>> = {
  north: { x: 0, z: 1 },
  south: { x: 0, z: -1 },
  west: { x: 1, z: 0 },
  east: { x: -1, z: 0 },
};
/** The street is north: a door there is the front door, then the others. */
const WALL_PRIORITY: readonly WallId[] = ['north', 'south', 'east', 'west'];

/** The front door of a storey and the way into the house from it, or null. */
export function frontDoor(layout: Pick<RoomLayout, 'width' | 'height' | 'cutout'>, floor: Pick<FloorLayout, 'items' | 'interiorWalls'>): { door: FurnitureItem & { position: Vec2 }; inward: Vec2 } | null {
  let best: { door: FurnitureItem & { position: Vec2 }; inward: Vec2; rank: number } | null = null;
  for (const item of floor.items) {
    if (item.type !== 'door' || !item.position) continue;
    const placed = item as FurnitureItem & { position: Vec2 };
    if (item.id === ENTRANCE_DOOR_ID) return { door: placed, inward: INWARD.north };
    const side = exteriorDoorWall(item, floor.interiorWalls ?? [], layout.width, layout.height, layout.cutout);
    if (!side) continue;
    const rank = WALL_PRIORITY.indexOf(side);
    if (!best || rank < best.rank) best = { door: placed, inward: INWARD[side], rank };
  }
  return best ? { door: best.door, inward: best.inward } : null;
}

/** A storey's clearance grid: per cell, metres to the nearest obstacle (0 outside the house). */
export interface ClearanceGrid {
  cols: number;
  rows: number;
  cell: number;
  x0: number;
  z0: number;
  /** Clearance from everything: walls, keep-out, furniture, stairs. */
  clear: Float32Array;
  /** Clearance from the structure alone: shell, keep-out and partitions, their doorways shut. */
  structure: Float32Array;
  /** Per cell, the nearest point of the structure (NaN past the cap). */
  nearX: Float32Array;
  nearZ: Float32Array;
  /** What `clear` measures, for exact distances: the shell's outline and every box. */
  outline: readonly Vec2[];
  boxes: readonly WalkCollider[];
}

/** A point written in place: the nearest-point helpers fill one per call. */
interface Point {
  x: number;
  z: number;
}

/** Distance from a point to a box's surface (0 inside it), writing the nearest point into `out`. */
function boxNearest(box: WalkCollider, x: number, z: number, out: Point): number {
  const dx = x - box.cx;
  const dz = z - box.cz;
  const u = dx * box.ax + dz * box.az;
  const v = dx * box.bx + dz * box.bz;
  const cu = Math.max(-box.hw, Math.min(box.hw, u));
  const cv = Math.max(-box.hd, Math.min(box.hd, v));
  out.x = box.cx + box.ax * cu + box.bx * cv;
  out.z = box.cz + box.az * cu + box.bz * cv;
  return Math.hypot(u - cu, v - cv);
}

function segmentNearest(a: Vec2, b: Vec2, x: number, z: number, out: Point): number {
  const vx = b.x - a.x;
  const vz = b.z - a.z;
  const lengthSquared = vx * vx + vz * vz;
  const t = lengthSquared < 1e-12 ? 0 : Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / lengthSquared));
  out.x = a.x + t * vx;
  out.z = a.z + t * vz;
  return Math.hypot(x - out.x, z - out.z);
}

/**
 * Rasterise a storey's clearance. Each obstacle touches only the cells
 * within the cap of it, so the cost follows the obstacles' reach, not
 * cells × obstacles.
 */
export function clearanceGrid(layout: RoomLayout, floorIndex: number): ClearanceGrid | null {
  const floor = layout.floors[floorIndex];
  if (!floor || !(layout.width > 0 && layout.height > 0)) return null;
  const cell = Math.max(FINE_CELL, Math.sqrt((layout.width * layout.height) / MAX_CELLS));
  const cols = Math.max(1, Math.ceil(layout.width / cell));
  const rows = Math.max(1, Math.ceil(layout.height / cell));
  const x0 = -layout.width / 2;
  const z0 = -layout.height / 2;
  const clear = new Float32Array(cols * rows);
  for (let row = 0; row < rows; row++) {
    const z = z0 + (row + 0.5) * cell;
    for (let col = 0; col < cols; col++) {
      if (isInsideBuilding(layout, x0 + (col + 0.5) * cell, z)) clear[row * cols + col] = CLEAR_CAP;
    }
  }
  const structure = clear.slice();
  const nearX = new Float32Array(cols * rows).fill(Number.NaN);
  const nearZ = new Float32Array(cols * rows).fill(Number.NaN);
  const scratch: Point = { x: 0, z: 0 };
  const visit = (
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    nearest: (x: number, z: number, out: Point) => number,
    toClear: boolean,
    toStructure: boolean
  ): void => {
    const colFrom = Math.max(0, Math.floor((minX - CLEAR_CAP - x0) / cell));
    const colTo = Math.min(cols - 1, Math.floor((maxX + CLEAR_CAP - x0) / cell));
    const rowFrom = Math.max(0, Math.floor((minZ - CLEAR_CAP - z0) / cell));
    const rowTo = Math.min(rows - 1, Math.floor((maxZ + CLEAR_CAP - z0) / cell));
    for (let row = rowFrom; row <= rowTo; row++) {
      const z = z0 + (row + 0.5) * cell;
      for (let col = colFrom; col <= colTo; col++) {
        const index = row * cols + col;
        const clearOpen = toClear && clear[index]! > 0;
        const structureOpen = toStructure && structure[index]! > 0;
        if (!clearOpen && !structureOpen) continue;
        const d = nearest(x0 + (col + 0.5) * cell, z, scratch);
        if (clearOpen && d < clear[index]!) clear[index] = d;
        if (structureOpen && d < structure[index]!) {
          structure[index] = d;
          nearX[index] = scratch.x;
          nearZ[index] = scratch.z;
        }
      }
    }
  };
  // The shell's outline (its walls are planes: no thickness), the keep-out,
  // the partitions with their door gaps and the furniture. The structure is
  // measured with every partition whole: a doorway beside a corridor doesn't
  // make the corridor wider.
  const outline = footprintOutline(layout);
  const boxes: WalkCollider[] = [];
  const keepOut: WalkCollider[] = [];
  for (const rect of floorKeepOut(layout, floorIndex)) {
    if (rect.cutout) continue;
    keepOut.push(boxCollider((rect.x0 + rect.x1) / 2, (rect.z0 + rect.z1) / 2, rect.x1 - rect.x0, rect.z1 - rect.z0, rect.rotation ?? 0, false));
  }
  const options = { roomWidth: layout.width, roomDepth: layout.height, cutout: layout.cutout, storeyHeight: storeyHeight(floor) };
  const passable: WalkCollider[] = [];
  for (const box of buildWalkColliders(floor.items, floor.interiorWalls ?? [], options)) {
    if (box.outdoor || (box.bottom !== undefined && box.bottom >= KNEE_CLEARANCE)) continue;
    passable.push(box);
  }
  const wholeWalls = buildWalkColliders([], floor.interiorWalls ?? [], options);
  const visitBox = (box: WalkCollider, toClear: boolean, toStructure: boolean): void =>
    visit(box.cx - box.aabbHalfW, box.cx + box.aabbHalfW, box.cz - box.aabbHalfD, box.cz + box.aabbHalfD, (x, z, out) => boxNearest(box, x, z, out), toClear, toStructure);
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]!;
    const b = outline[(i + 1) % outline.length]!;
    visit(Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.z, b.z), Math.max(a.z, b.z), (x, z, out) => segmentNearest(a, b, x, z, out), true, true);
  }
  for (const box of keepOut) visitBox(box, true, true);
  for (const box of wholeWalls) visitBox(box, false, true);
  for (const box of passable) visitBox(box, true, false);
  boxes.push(...keepOut, ...passable);
  return { cols, rows, cell, x0, z0, clear, structure, nearX, nearZ, outline, boxes };
}

/** The exact clearance at a point, from the obstacles the grid was built from. */
function exactClearance(layout: RoomLayout, grid: ClearanceGrid, x: number, z: number): number {
  if (!isInsideBuilding(layout, x, z)) return 0;
  const out: Point = { x: 0, z: 0 };
  let best = CLEAR_CAP;
  for (let i = 0; i < grid.outline.length; i++) best = Math.min(best, segmentNearest(grid.outline[i]!, grid.outline[(i + 1) % grid.outline.length]!, x, z, out));
  for (const box of grid.boxes) {
    if (Math.abs(x - box.cx) - box.aabbHalfW >= best || Math.abs(z - box.cz) - box.aabbHalfD >= best) continue;
    best = Math.min(best, boxNearest(box, x, z, out));
  }
  return best;
}

function cellCentre(grid: ClearanceGrid, index: number): Vec2 {
  return { x: grid.x0 + ((index % grid.cols) + 0.5) * grid.cell, z: grid.z0 + (Math.floor(index / grid.cols) + 0.5) * grid.cell };
}

/** Per cell, the index of the room it lies in, -1 for none. */
function roomLabels(grid: ClearanceGrid, shapes: readonly ZoneShape[], rooms: readonly DetectedRoom[]): Int32Array {
  const labels = new Int32Array(grid.cols * grid.rows).fill(-1);
  rooms.forEach((room, index) => {
    const shape = shapes[index]!;
    const xs = room.outline.map((p) => p.x);
    const zs = room.outline.map((p) => p.z);
    const colFrom = Math.max(0, Math.floor((Math.min(...xs) - grid.x0) / grid.cell));
    const colTo = Math.min(grid.cols - 1, Math.floor((Math.max(...xs) - grid.x0) / grid.cell));
    const rowFrom = Math.max(0, Math.floor((Math.min(...zs) - grid.z0) / grid.cell));
    const rowTo = Math.min(grid.rows - 1, Math.floor((Math.max(...zs) - grid.z0) / grid.cell));
    for (let row = rowFrom; row <= rowTo; row++) {
      const z = grid.z0 + (row + 0.5) * grid.cell;
      for (let col = colFrom; col <= colTo; col++) {
        const cellIndex = row * grid.cols + col;
        if (labels[cellIndex] !== -1 || grid.structure[cellIndex] === 0) continue;
        if (zoneContains(shape, grid.x0 + (col + 0.5) * grid.cell, z)) labels[cellIndex] = index;
      }
    }
  });
  return labels;
}

const NEIGHBOUR_DC = [1, -1, 0, 0, 1, 1, -1, -1] as const;
const NEIGHBOUR_DR = [0, 0, 1, -1, 1, -1, 1, -1] as const;

/**
 * Breadth-first from `start` over cells with at least `radius` clearance, no
 * corner cutting: each cell's parent (-2 unseen) and its step count.
 */
function reach(grid: ClearanceGrid, start: number, radius: number): { parent: Int32Array; steps: Int32Array } {
  const parent = new Int32Array(grid.cols * grid.rows).fill(-2);
  const steps = new Int32Array(grid.cols * grid.rows);
  const queue = new Int32Array(grid.cols * grid.rows);
  const open = (col: number, row: number): boolean =>
    col >= 0 && row >= 0 && col < grid.cols && row < grid.rows && grid.clear[row * grid.cols + col]! >= radius;
  parent[start] = -1;
  queue[0] = start;
  let head = 0;
  let tail = 1;
  while (head < tail) {
    const index = queue[head++]!;
    const col = index % grid.cols;
    const row = Math.floor(index / grid.cols);
    for (let n = 0; n < 8; n++) {
      const dc = NEIGHBOUR_DC[n]!;
      const dr = NEIGHBOUR_DR[n]!;
      if (!open(col + dc, row + dr)) continue;
      if (n >= 4 && !(open(col + dc, row) && open(col, row + dr))) continue;
      const next = (row + dr) * grid.cols + col + dc;
      if (parent[next] !== -2) continue;
      parent[next] = index;
      steps[next] = steps[index]! + 1;
      queue[tail++] = next;
    }
  }
  return { parent, steps };
}

/** The path from the search's start to `end`, as points, thinned to where it turns. */
function routePoints(grid: ClearanceGrid, parent: Int32Array, end: number): Vec2[] {
  const cells: number[] = [];
  for (let index = end; index >= 0; index = parent[index]!) cells.push(index);
  cells.reverse();
  const points: Vec2[] = [];
  let lastStep = -1;
  for (let i = 0; i < cells.length; i++) {
    const step = i + 1 < cells.length ? cells[i + 1]! - cells[i]! : -1;
    if (i === 0 || i === cells.length - 1 || step !== lastStep) points.push(cellCentre(grid, cells[i]!));
    lastStep = step;
  }
  if (points.length <= MAX_ROUTE_POINTS) return points;
  const every = Math.ceil(points.length / MAX_ROUTE_POINTS);
  return points.filter((_point, i) => i % every === 0 || i === points.length - 1);
}

/** The free cell nearest `at` with `radius` clearance, within `search` of it; -1 when none. */
function nearestOpenCell(grid: ClearanceGrid, at: Vec2, radius: number, search: number): number {
  const centreCol = Math.floor((at.x - grid.x0) / grid.cell);
  const centreRow = Math.floor((at.z - grid.z0) / grid.cell);
  const span = Math.ceil(search / grid.cell);
  let best = -1;
  let bestDistance = Infinity;
  for (let row = centreRow - span; row <= centreRow + span; row++) {
    for (let col = centreCol - span; col <= centreCol + span; col++) {
      if (col < 0 || row < 0 || col >= grid.cols || row >= grid.rows) continue;
      const index = row * grid.cols + col;
      if (grid.clear[index]! < radius) continue;
      const p = cellCentre(grid, index);
      const distance = Math.hypot(p.x - at.x, p.z - at.z);
      if (distance <= search && distance < bestDistance) {
        best = index;
        bestDistance = distance;
      }
    }
  }
  return best;
}

/** The longest stretch of the segment from `from` along `dir` (unit), `length` long, that no box covers. */
function widestGap(from: Vec2, dir: Vec2, length: number, boxes: readonly WalkCollider[]): number {
  const covered: Array<[number, number]> = [];
  for (const box of boxes) {
    const px = from.x - box.cx;
    const pz = from.z - box.cz;
    const pu = px * box.ax + pz * box.az;
    const pv = px * box.bx + pz * box.bz;
    const du = dir.x * box.ax + dir.z * box.az;
    const dv = dir.x * box.bx + dir.z * box.bz;
    let t0 = 0;
    let t1 = length;
    for (const [p, d, half] of [[pu, du, box.hw], [pv, dv, box.hd]] as const) {
      if (Math.abs(d) < 1e-12) {
        if (Math.abs(p) >= half) t1 = -1;
        continue;
      }
      const a = (-half - p) / d;
      const b = (half - p) / d;
      t0 = Math.max(t0, Math.min(a, b));
      t1 = Math.min(t1, Math.max(a, b));
    }
    if (t1 - t0 > 1e-4) covered.push([t0, t1]);
  }
  covered.sort((a, b) => a[0] - b[0]);
  let widest = 0;
  let free = 0;
  for (const [start, end] of covered) {
    widest = Math.max(widest, start - free);
    free = Math.max(free, end);
  }
  return Math.max(widest, length - free);
}

/** What a room's measurements came to, before any rule is applied. */
interface RoomFacts {
  /** Its anchor, rounded: the finding ids, so they follow the room and not its place in the list. */
  key: string;
  type: RoomType | null;
  corridor: {
    /** The narrowest wall-to-wall width along the spine, and where. */
    walls: number;
    wallsAt: Vec2;
    /** The narrowest gap furniture leaves across the spine, and where; null when nothing stands in it. */
    pinch: number | null;
    pinchAt: Vec2 | null;
  } | null;
  /** The largest free circle (a room that is not a corridor, 2 m² or more), and the walls' own. */
  turning: { diameter: number; at: Vec2; empty: number } | null;
}

type RouteFacts =
  | { kind: 'noEntrance' }
  | { kind: 'entranceBlocked'; door: FurnitureItem & { position: Vec2 }; inside: Vec2 }
  | { kind: 'searched'; targets: Array<{ room: RouteTarget; points: Vec2[] | null; anchor: Vec2 | null }> };

/** A storey's measurements, whatever the rule set: worked out once per layout object. */
export interface StoreyAccess {
  cell: number;
  rooms: RoomFacts[];
  /** On the entrance storey only; null elsewhere, and past the cut-off when the door is fine. */
  route: RouteFacts | null;
}

/** Whether a room's furniture makes it a place the route must reach. */
function holdsTarget(target: RouteTarget, items: readonly FurnitureItem[]): boolean {
  return target === 'kitchen' ? isKitchenRoom(items) : roomHolds(target, items);
}

/** The doors that open into a room: a point just to one side of the door lies in it. */
function doorsInto(shape: ZoneShape, doors: readonly (FurnitureItem & { position: Vec2 })[]): number {
  let count = 0;
  for (const door of doors) {
    const r = door.rotation ?? 0;
    const nx = Math.sin(r) * DOOR_PROBE;
    const nz = Math.cos(r) * DOOR_PROBE;
    if (zoneContains(shape, door.position.x + nx, door.position.z + nz) || zoneContains(shape, door.position.x - nx, door.position.z - nz)) count++;
  }
  return count;
}

/** Forward neighbours (right, down, down-right, down-left): each pair of cells is looked at once. */
const SPINE_DC = [1, 0, 1, -1] as const;
const SPINE_DR = [0, 1, 1, 1] as const;

/** Per room, the pairs of cells either side of a spine: the width across there, and the cross-section's start and direction. */
interface SpinePair {
  width: number;
  at: Vec2;
  from: Vec2;
  dir: Vec2;
}

function spinePairs(grid: ClearanceGrid, labels: Int32Array, roomCount: number): SpinePair[][] {
  const pairs: SpinePair[][] = Array.from({ length: roomCount }, () => []);
  for (let index = 0; index < labels.length; index++) {
    const room = labels[index]!;
    if (room < 0) continue;
    const s = grid.structure[index]!;
    const fx = grid.nearX[index]!;
    if (!(s > EPSILON) || s >= CLEAR_CAP || Number.isNaN(fx)) continue;
    const fz = grid.nearZ[index]!;
    const col = index % grid.cols;
    const row = Math.floor(index / grid.cols);
    const p = cellCentre(grid, index);
    const vx = fx - p.x;
    const vz = fz - p.z;
    for (let n = 0; n < 4; n++) {
      const c2 = col + SPINE_DC[n]!;
      const r2 = row + SPINE_DR[n]!;
      if (c2 < 0 || c2 >= grid.cols || r2 >= grid.rows) continue;
      const other = r2 * grid.cols + c2;
      if (labels[other] !== room) continue;
      const gx = grid.nearX[other]!;
      if (Number.isNaN(gx) || !(grid.structure[other]! > EPSILON) || grid.structure[other]! >= CLEAR_CAP) continue;
      const gz = grid.nearZ[other]!;
      // Each cell's own way to its nearest wall: opposite ways across a spine.
      const q = cellCentre(grid, other);
      const wx = gx - q.x;
      const wz = gz - q.z;
      const cos = (vx * wx + vz * wz) / (Math.hypot(vx, vz) * Math.hypot(wx, wz));
      if (!(cos < SPINE_COS)) continue;
      // Across the corridor: from one nearest wall point to the other. Never
      // less than the true width (a wall's end or corner is no closer than its face).
      const width = Math.hypot(gx - fx, gz - fz);
      if (!(width > EPSILON)) continue;
      const dir = { x: (gx - fx) / width, z: (gz - fz) / width };
      pairs[room]!.push({ width, at: { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 }, from: { x: fx, z: fz }, dir });
    }
  }
  return pairs;
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

/** The largest free circle round a cell, found to a quarter cell with exact distances. */
function refineTurning(layout: RoomLayout, grid: ClearanceGrid, index: number): { radius: number; at: Vec2 } {
  const centre = cellCentre(grid, index);
  let best = { radius: grid.clear[index]!, at: centre };
  const step = grid.cell / REFINE_STEPS;
  for (let i = -REFINE_STEPS; i <= REFINE_STEPS; i++) {
    for (let j = -REFINE_STEPS; j <= REFINE_STEPS; j++) {
      const at = { x: centre.x + i * step, z: centre.z + j * step };
      const radius = exactClearance(layout, grid, at.x, at.z);
      if (radius > best.radius) best = { radius, at };
    }
  }
  return best;
}

function roundedKey(point: Vec2): string {
  return `${point.x.toFixed(2)},${point.z.toFixed(2)}`;
}

/** Measure a storey: its rooms' corridors and turning circles, and the route on the entrance storey. */
export function measureStorey(layout: RoomLayout, floorIndex: number): StoreyAccess | null {
  const floor = layout.floors[floorIndex];
  if (!floor) return null;
  const grid = clearanceGrid(layout, floorIndex);
  if (!grid) return null;
  const capped = hasTooManyWalls(floor);
  const rooms = capped ? [] : floorRooms(layout as KeepOutBuilding, floorIndex);
  const shapes = rooms.map((room) => regionShape(room));
  const labels = roomLabels(grid, shapes, rooms);
  const inRooms = shapes.map((shape) => itemsInZone(shape, floor.items));
  const doors = floor.items.filter((item): item is FurnitureItem & { position: Vec2 } => item.type === 'door' && item.position !== undefined);
  // Per room: its largest clearance, from everything and from the walls alone.
  const best = rooms.map(() => ({ clear: -1, clearAt: -1, structure: -1 }));
  for (let index = 0; index < labels.length; index++) {
    const room = labels[index]!;
    if (room < 0) continue;
    const entry = best[room]!;
    if (grid.clear[index]! > entry.clear) {
      entry.clear = grid.clear[index]!;
      entry.clearAt = index;
    }
    if (grid.structure[index]! > entry.structure) entry.structure = grid.structure[index]!;
  }
  const spines = spinePairs(grid, labels, rooms.length);
  const facts: RoomFacts[] = rooms.map((room, roomIndex) => {
    const entry = best[roomIndex]!;
    const fact: RoomFacts = { key: roundedKey(room.anchor), type: classifyRoom(inRooms[roomIndex]!), corridor: null, turning: null };
    if (entry.clearAt < 0) return fact;
    const pairs = spines[roomIndex]!;
    const typical = pairs.length > 0 ? median(pairs.map((pair) => pair.width)) : Infinity;
    const corridorLike =
      typical < CORRIDOR_MAX_WIDTH && room.area >= CORRIDOR_ELONGATION * typical * typical && doorsInto(shapes[roomIndex]!, doors) >= CORRIDOR_MIN_DOORS;
    if (corridorLike) {
      let walls = pairs[0]!;
      for (const pair of pairs) if (pair.width < walls.width) walls = pair;
      // Furniture standing in it: across the spine, the widest gap left (a
      // piece in the middle leaves two; the wider one is the way past).
      const xs = room.outline.map((p) => p.x);
      const zs = room.outline.map((p) => p.z);
      const [minX, maxX, minZ, maxZ] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
      const near = grid.boxes.filter(
        (box) => box.cx + box.aabbHalfW > minX && box.cx - box.aabbHalfW < maxX && box.cz + box.aabbHalfD > minZ && box.cz - box.aabbHalfD < maxZ
      );
      let pinch: SpinePair | null = null;
      let pinchWidth = Infinity;
      if (near.length > 0) {
        for (const pair of pairs) {
          const gap = widestGap(pair.from, pair.dir, pair.width, near);
          if (gap < pair.width - PINCH_MARGIN && gap < pinchWidth) {
            pinch = pair;
            pinchWidth = gap;
          }
        }
      }
      fact.corridor = { walls: walls.width, wallsAt: walls.at, pinch: pinch ? pinchWidth : null, pinchAt: pinch?.at ?? null };
      return fact;
    }
    if (room.area < MIN_TURNING_ROOM_AREA) return fact;
    const refined = refineTurning(layout, grid, entry.clearAt);
    fact.turning = { diameter: 2 * refined.radius, at: refined.at, empty: 2 * (entry.structure + grid.cell / 2) };
    return fact;
  });

  let route: RouteFacts | null = null;
  if (floorIndex === entranceStorey(layout)) {
    const entry = frontDoor(layout, floor);
    if (!entry) {
      route = { kind: 'noEntrance' };
    } else {
      const { door, inward } = entry;
      const inside = { x: door.position.x + inward.x * ENTRY_STEP, z: door.position.z + inward.z * ENTRY_STEP };
      const start = nearestOpenCell(grid, inside, CHAIR_RADIUS, ENTRY_SEARCH);
      if (start < 0) {
        route = { kind: 'entranceBlocked', door, inside };
      } else if (!capped) {
        // No rooms detected (past the cut-off): nothing to route to, and the panel says why.
        const { parent, steps } = reach(grid, start, CHAIR_RADIUS);
        const targets = ROUTE_TARGETS.map((target) => {
          const ofKind = new Set(rooms.map((_room, index) => index).filter((index) => holdsTarget(target, inRooms[index]!)));
          if (ofKind.size === 0) return { room: target, points: null, anchor: null };
          // The cell of such a room the search reached in the fewest steps.
          let reached = -1;
          for (let index = 0; index < labels.length; index++) {
            if (!ofKind.has(labels[index]!) || parent[index] === -2) continue;
            if (reached < 0 || steps[index]! < steps[reached]!) reached = index;
          }
          const first = rooms[[...ofKind][0]!]!.anchor;
          return { room: target, points: reached >= 0 ? routePoints(grid, parent, reached) : null, anchor: first };
        });
        route = { kind: 'searched', targets };
      }
    }
  }
  return { cell: grid.cell, rooms: facts, route };
}

const storeyCache = new WeakMap<RoomLayout, Map<number, StoreyAccess | null>>();

/** `measureStorey`, kept while the layout is the same object: a rule set change measures nothing again. */
export function storeyAccess(layout: RoomLayout, floorIndex: number): StoreyAccess | null {
  let byFloor = storeyCache.get(layout);
  if (!byFloor) {
    byFloor = new Map();
    storeyCache.set(layout, byFloor);
  }
  if (!byFloor.has(floorIndex)) byFloor.set(floorIndex, measureStorey(layout, floorIndex));
  return byFloor.get(floorIndex) ?? null;
}

/** One door's check: a finding when its clear width is under the rule. */
function doorFinding(door: FurnitureItem & { position: Vec2 }, rules: AccessRules): AccessFinding | null {
  const width = doorClearWidth(door);
  if (width + EPSILON >= rules.door) return null;
  const span = doorClearSpan(door);
  return { id: `door:${door.id}`, kind: 'door', itemId: door.id, width, need: rules.door, at: door.position, mark: { kind: 'span', ...span } };
}

/**
 * Check one storey against a rule set. Doors on every storey; rooms and
 * corridors where rooms are detected; the step-free route on the entrance
 * storey only.
 */
export function checkAccess(layout: RoomLayout, floorIndex: number, ruleSet: AccessRuleSetId): AccessReport {
  const rules = ACCESS_RULES[ruleSet];
  const floor = layout.floors[floorIndex];
  const report: AccessReport = {
    rules,
    floorIndex,
    entranceFloorIndex: entranceStorey(layout),
    findings: [],
    routes: [],
    doorsChecked: 0,
    roomsChecked: 0,
    corridorsChecked: 0,
    roomsCapped: floor ? hasTooManyWalls(floor) : false,
  };
  if (!floor) return report;
  for (const item of floor.items) {
    if (item.type !== 'door' || !item.position) continue;
    report.doorsChecked++;
    const finding = doorFinding(item as FurnitureItem & { position: Vec2 }, rules);
    if (finding) report.findings.push(finding);
  }
  const storey = storeyAccess(layout, floorIndex);
  if (!storey) return report;
  // Within a grid cell of the rule, the grid can't tell for sure: "about".
  const approx = (width: number, need: number): boolean => Math.abs(width - need) < storey.cell;
  for (const room of storey.rooms) {
    if (room.corridor) {
      report.corridorsChecked++;
      const { walls, wallsAt, pinch, pinchAt } = room.corridor;
      const need = rules.corridor;
      if (walls + EPSILON < need) {
        report.findings.push({
          id: `corridor-walls:${room.key}`,
          kind: 'corridor',
          width: walls,
          need,
          cause: 'walls',
          approx: approx(walls, need),
          at: wallsAt,
          mark: { kind: 'circle', x: wallsAt.x, z: wallsAt.z, r: walls / 2, need },
        });
      }
      if (pinch !== null && pinchAt && pinch + EPSILON < need) {
        report.findings.push({
          id: `corridor-furniture:${room.key}`,
          kind: 'corridor',
          width: pinch,
          need,
          cause: 'furniture',
          approx: approx(pinch, need),
          at: pinchAt,
          mark: { kind: 'circle', x: pinchAt.x, z: pinchAt.z, r: pinch / 2, need },
        });
      }
      continue;
    }
    if (!room.turning) continue;
    report.roomsChecked++;
    const { diameter, at, empty } = room.turning;
    const need = rules.turning;
    if (diameter + EPSILON >= need) continue;
    report.findings.push({
      id: `turning:${room.key}`,
      kind: 'turning',
      room: room.type,
      width: diameter,
      need,
      cause: empty + EPSILON < need ? 'size' : 'furniture',
      approx: approx(diameter, need),
      at,
      mark: { kind: 'circle', x: at.x, z: at.z, r: diameter / 2, need },
    });
  }
  const route = storey.route;
  if (route?.kind === 'noEntrance') report.findings.push({ id: 'noEntrance', kind: 'noEntrance', at: null, mark: null });
  if (route?.kind === 'entranceBlocked') {
    const { door, inside } = route;
    report.findings.push({ id: `entranceBlocked:${door.id}`, kind: 'entranceBlocked', itemId: door.id, at: door.position, mark: { kind: 'point', ...inside } });
  }
  if (route?.kind === 'searched') {
    for (const { room, points, anchor } of route.targets) {
      if (points) report.routes.push({ room, points });
      else if (anchor) report.findings.push({ id: `routeBlocked:${room}`, kind: 'routeBlocked', room, at: anchor, mark: { kind: 'point', x: anchor.x, z: anchor.z } });
      else report.findings.push({ id: `routeMissing:${room}`, kind: 'routeMissing', room, at: null, mark: null });
    }
  }
  return report;
}

/** Reports kept per layout, so the panel and every plan repaint share one pass. */
const reportCache = new WeakMap<RoomLayout, Map<string, AccessReport>>();

/** `checkAccess`, kept while the layout is the same object. */
export function accessReport(layout: RoomLayout, floorIndex: number, ruleSet: AccessRuleSetId): AccessReport {
  let byKey = reportCache.get(layout);
  if (!byKey) {
    byKey = new Map();
    reportCache.set(layout, byKey);
  }
  const key = `${floorIndex}:${ruleSet}`;
  let report = byKey.get(key);
  if (!report) {
    report = checkAccess(layout, floorIndex, ruleSet);
    byKey.set(key, report);
  }
  return report;
}

/** What the plan and the panel call once this module has loaded (it loads on first use). */
export type AccessReporter = typeof accessReport;
