/**
 * "Will it fit?" (#1109): the way a large item would be carried in, from
 * the front door to where it stands, and the first place on it where the
 * item likely won't pass. Pure; built when the player asks, never per frame.
 *
 * The item is carried on its edge, so the route is found on a grid of the
 * storey's structure (shell and partitions with their door gaps, stairs,
 * stairwell holes) inflated by half its thinnest side: the same colliders the
 * walkers' nav (`lib/npc-path`) rasterises, at a radius that follows the item.
 * A doorway is always a way through on that grid, as the walkers' door links
 * are: whether the item passes it is the door check's call, not the grid's.
 * A passage narrower than the item is taken only when there's no other way,
 * and is then the pinch.
 *
 * Each door on the route is checked against the item's box in every
 * orientation (and a sofa's diagonal depth, tilted back on its legs): clear
 * width and height, then the room to turn in front of the door and behind
 * it, with the classic rectangle-round-a-corner bound. Stairs: clear flight
 * width, headroom square to the pitch (`stairHeadroom`), a winder's turn.
 *
 * A real carry turns the item in 3D, which this doesn't search: the model is
 * conservative, and the panel words it "likely fits" / "check this door".
 * Movable furniture is left out: it can be moved out of the way on the day.
 */

import { deliveryCandidate } from './delivery-candidate';
import { stairwellKeepOut } from './floor-keep-out';
import { isInsideBuilding } from './footprint';
import { INTERIOR_WALL_THICKNESS, isOpening } from './opening-snap';
import { DOOR_FRAME, doorLeafSpans, doorWalkNarrowed, doorWalkSpan } from './opening-style';
import { floorStairHeadroom, stairSteps, stairToWorld, winderLayout } from './stairs';
import { stairRise, storeyHeight } from './storeys';
import { ENTRANCE_DOOR_ID, entrancePlanOutline } from './street';
import { type WalkCollider, boxCollider, buildShellColliders, buildStreetColliders, buildWalkColliders, streetSiteOf } from './walk-collision';
import type { FurnitureItem, RoomLayout } from './types';

/** Room kept clear each side when the item passes an opening (m): a hand either side. */
const PASS_MARGIN = 0.02;
/** Less spare than this (m) and the spot is "tight": check it with a tape. */
const TIGHT_SPARE = 0.05;
/** An open hinged leaf stands in its own opening this thick (m). */
const LEAF_THICKNESS = 0.045;
/** A handrail and the strings take this off a flight's width (m). */
const STAIR_RAIL = 0.08;
/** Lot kept round the house on the grid (m): the front path and the porch. */
const OUTSIDE_MARGIN = 1.5;
/** Finest grid cell (m), and the most cells a storey's grid may have. */
const MIN_CELL = 0.08;
const MAX_CELLS = 90_000;
/** Below this clearance (m) a cell is solid: the inside of a wall. */
const SOLID_CLEARANCE = 0.1;
/** What a cell narrower than the item costs: taken only when nothing else leads there. */
const NARROW_COST = 400;
/** A cell in the gap of a door the item likely won't pass: dearer than a narrow passage. */
const BLOCKED_DOOR_COST = 1000;
/** A cell in the gap of a tight door: another way through a clear one wins when it is about as short. */
const TIGHT_DOOR_COST = 4;
/** How far the room in front of a door is measured (m). */
const MAX_DEPTH = 6;
const DEPTH_STEP = 0.04;
/** Seating whose side profile is an L: tilted back it passes narrower than its depth. */
const SEATING_WITH_BACK: ReadonlySet<string> = new Set(['sofa', 'loveseat', 'armchair', 'recliner', 'corner-sofa', 'chaise-longue']);

export type DeliveryReason =
  /** The opening is narrower than every way the item could go through. */
  | 'door-width'
  /** Wide enough on its side, but the opening is too low for it. */
  | 'door-height'
  /** The item goes through the opening, but there's no room to turn it in line. */
  | 'door-turn'
  /** A passage on the way is narrower than the item. */
  | 'passage'
  | 'stair-width'
  | 'stair-headroom'
  /** A winder's turn is too tight for the item's length. */
  | 'stair-turn'
  /** Nothing leads from one storey to the next. */
  | 'no-stairs'
  /** No way at all from the door to the item's spot. */
  | 'no-way';

/** A spot on the route the panel and the plan name. */
export interface DeliverySpot {
  floorIndex: number;
  floorId: string;
  x: number;
  z: number;
  kind: 'door' | 'passage' | 'stairs' | 'nowhere';
  /** Why it is a pinch; for a tight spot, why it is close. */
  reason: DeliveryReason;
  /** The door or stair item, when the spot is one. */
  itemId?: string;
  /** What the item needs here and what there is (m), when the reason is a size. */
  need?: number;
  have?: number;
}

/** One storey's stretch of the route, as plan points (world x, z). */
export interface DeliveryLeg {
  floorIndex: number;
  floorId: string;
  points: Array<[number, number]>;
}

export type DeliveryResult =
  /** No pinch found: tight spots are worth measuring. */
  | { status: 'fits'; legs: DeliveryLeg[]; tight: DeliverySpot[] }
  /** The first place on the route the item likely won't pass. */
  | { status: 'pinch'; legs: DeliveryLeg[]; tight: DeliverySpot[]; pinch: DeliverySpot }
  /** The house has no outside door to bring it in through. */
  | { status: 'no-door' }
  /** Not an item the check is for (gone, unplaced, small, in the wall, on the lot). */
  | { status: 'not-applicable' };

/** What the check reads of a house. */
export type DeliveryBuilding = Pick<RoomLayout, 'width' | 'height' | 'floors' | 'terrain' | 'entrance' | 'cutout' | 'roof' | 'frontage' | 'neighbours'>;

// ── the item's shape ─────────────────────────────────────────────────────

/** One way of carrying the item through an opening: across it, upright in it, and along the way. */
interface Carry {
  across: number;
  up: number;
  along: number;
  /** Tilted back on its legs: never better than "tight". */
  tilted: boolean;
}

/** Every way the box goes through an opening, and a seat's tilt (its diagonal depth). */
export function carryOrientations(item: Pick<FurnitureItem, 'type' | 'width' | 'depth' | 'height'>): Carry[] {
  const { width: w, depth: d, height: h } = item;
  const carries: Carry[] = [
    { across: w, up: d, along: h, tilted: false },
    { across: d, up: w, along: h, tilted: false },
    { across: w, up: h, along: d, tilted: false },
    { across: h, up: w, along: d, tilted: false },
    { across: d, up: h, along: w, tilted: false },
    { across: h, up: d, along: w, tilted: false },
  ];
  if (SEATING_WITH_BACK.has(item.type)) {
    const tilt = diagonalDepth(d, h);
    carries.push({ across: tilt.width, up: tilt.extent, along: w, tilted: true });
  }
  return carries;
}

/**
 * A seat's diagonal depth: the narrowest a sofa's side profile gets when it
 * is tilted back, and how tall it stands then. The retailers' measuring
 * guides take it as a straight edge from the top of the back to the front of
 * the seat, measured from the bottom back corner: the narrowest width of that
 * side profile's hull over every tilt, never more than min(depth, height).
 * A tilt is never better than "tight": the panel says to measure it.
 */
export function diagonalDepth(depth: number, height: number): { width: number; extent: number } {
  const seat = Math.min(0.45, height * 0.55);
  const hull: Array<[number, number]> = [[0, 0], [depth, 0], [depth, seat], [0, height]];
  let best = { width: Math.min(depth, height), extent: Math.max(depth, height) };
  for (let i = 0; i < hull.length; i++) {
    const [ax, ay] = hull[i]!;
    const [bx, by] = hull[(i + 1) % hull.length]!;
    const length = Math.hypot(bx - ax, by - ay);
    if (length < 1e-9) continue;
    const nx = -(by - ay) / length;
    const ny = (bx - ax) / length;
    let lo = Infinity;
    let hi = -Infinity;
    let along0 = Infinity;
    let along1 = -Infinity;
    for (const [px, py] of hull) {
      const across = (px - ax) * nx + (py - ay) * ny;
      const along = (px - ax) * ny - (py - ay) * nx;
      lo = Math.min(lo, across);
      hi = Math.max(hi, across);
      along0 = Math.min(along0, along);
      along1 = Math.max(along1, along);
    }
    if (hi - lo < best.width - 1e-9) best = { width: hi - lo, extent: along1 - along0 };
  }
  return best;
}

/**
 * The longest rectangle `thickness` wide that turns a right-angled corner
 * from a passage `w1` wide into one `w2` wide, flat on the floor: the
 * minimum over the turn of (w1·sinθ + w2·cosθ − t) / (sinθ·cosθ). With no
 * thickness it is the ladder's (w1^⅔ + w2^⅔)^³⁄₂.
 */
export function cornerLength(w1: number, w2: number, thickness: number): number {
  if (!(w1 > thickness && w2 > thickness)) return 0;
  let best = Infinity;
  const steps = 180;
  for (let i = 1; i < steps; i++) {
    const theta = (i / steps) * (Math.PI / 2);
    const s = Math.sin(theta);
    const c = Math.cos(theta);
    best = Math.min(best, (w1 * s + w2 * c - thickness) / (s * c));
  }
  return Math.max(0, best);
}

// ── the storey's grid ────────────────────────────────────────────────────

interface Grid {
  floorIndex: number;
  cols: number;
  rows: number;
  cell: number;
  x0: number;
  z0: number;
  /** Distance (m) from each cell's centre to the structure, capped. */
  clear: Float32Array;
  /** Per cell, 1 + the index into `doors` of the doorway strip it lies on, or 0. */
  doorway: Int32Array;
  /** Per cell, 1 inside a doorway's gap (within the wall's thickness): where the door's own cost is paid. */
  inGap: Uint8Array;
  doors: Doorway[];
  colliders: WalkCollider[];
  /** Whether outside the walls is open ground (the entry storey) or a drop. */
  outsideOpen: boolean;
}

interface Doorway {
  item: FurnitureItem;
  x: number;
  z: number;
  /** Unit normal across the wall. */
  nx: number;
  nz: number;
  /** Half the wall's thickness (m). */
  wallHalf: number;
  /** Whether the item passes it, worked out before the search so the route can avoid it. */
  verdict: Verdict;
}

function boxDistance(box: WalkCollider, x: number, z: number): number {
  const dx = x - box.cx;
  const dz = z - box.cz;
  const u = Math.abs(dx * box.ax + dz * box.az) - box.hw;
  const v = Math.abs(dx * box.bx + dz * box.bz) - box.hd;
  return Math.hypot(Math.max(u, 0), Math.max(v, 0));
}

function cellIndex(grid: Grid, x: number, z: number): number {
  const col = Math.floor((x - grid.x0) / grid.cell);
  const row = Math.floor((z - grid.z0) / grid.cell);
  if (col < 0 || row < 0 || col >= grid.cols || row >= grid.rows) return -1;
  return row * grid.cols + col;
}

const cellX = (grid: Grid, index: number): number => grid.x0 + ((index % grid.cols) + 0.5) * grid.cell;
const cellZ = (grid: Grid, index: number): number => grid.z0 + (Math.floor(index / grid.cols) + 0.5) * grid.cell;

/** The doorway a door makes, at the middle of the part a body can pass (`doorWalkSpan`). */
function doorwayOf(item: FurnitureItem, wallHalf: number): Doorway {
  const rotation = item.rotation ?? 0;
  const [from, to] = doorWalkSpan(item);
  const along = (from + to) / 2;
  return {
    item,
    x: item.position!.x + Math.cos(rotation) * along,
    z: item.position!.z - Math.sin(rotation) * along,
    nx: Math.sin(rotation),
    nz: Math.cos(rotation),
    wallHalf,
    verdict: { level: 'clear' },
  };
}

function buildGrid(building: DeliveryBuilding, floorIndex: number, outsideOpen: boolean, radius: number, carries: readonly Carry[]): Grid {
  const floor = building.floors[floorIndex]!;
  const footprint = { width: building.width, height: building.height, cutout: building.cutout };
  const interiorWalls = floor.interiorWalls ?? [];
  // The structure only: doors and windows make the partitions' gaps, stairs stand solid.
  const fixed = floor.items.filter((item) => item.position && (isOpening(item.type) || item.type === 'stairs'));
  const colliders: WalkCollider[] = [
    ...buildShellColliders({ width: building.width, depth: building.height, floors: building.floors, terrain: building.terrain, entrance: building.entrance, cutout: building.cutout }, floorIndex),
    ...buildWalkColliders(fixed, interiorWalls, { roomWidth: building.width, roomDepth: building.height, cutout: building.cutout }),
  ];
  if (outsideOpen) {
    // Out on the path: the neighbours' houses either side stand in the way too.
    colliders.push(
      ...buildStreetColliders(
        streetSiteOf({
          width: building.width,
          depth: building.height,
          floors: building.floors,
          terrain: building.terrain,
          entrance: building.entrance,
          frontage: building.frontage,
          cutout: building.cutout,
          ...(building.roof ? { roof: building.roof } : {}),
          ...(building.neighbours ? { neighbours: building.neighbours } : {}),
        })
      )
    );
  }
  for (const rect of stairwellKeepOut(building.floors, floorIndex)) {
    colliders.push(boxCollider((rect.x0 + rect.x1) / 2, (rect.z0 + rect.z1) / 2, rect.x1 - rect.x0, rect.z1 - rect.z0, rect.rotation ?? 0, false));
  }

  const margin = outsideOpen ? OUTSIDE_MARGIN : 0.3;
  const spanX = building.width + 2 * margin;
  const spanZ = building.height + 2 * margin;
  const cell = Math.max(MIN_CELL, Math.sqrt((spanX * spanZ) / MAX_CELLS));
  const cols = Math.max(1, Math.ceil(spanX / cell));
  const rows = Math.max(1, Math.ceil(spanZ / cell));
  const x0 = -spanX / 2;
  const z0 = -spanZ / 2;
  const cap = radius + 0.3;
  const clear = new Float32Array(cols * rows).fill(cap);
  const grid: Grid = { floorIndex, cols, rows, cell, x0, z0, clear, doorway: new Int32Array(cols * rows), inGap: new Uint8Array(cols * rows), doors: [], colliders, outsideOpen };

  if (!outsideOpen) {
    // Upstairs, past the walls is a drop.
    for (let i = 0; i < clear.length; i++) if (!isInsideBuilding(footprint, cellX(grid, i), cellZ(grid, i))) clear[i] = 0;
  }
  for (const box of colliders) {
    const reach = cap + cell;
    const c0 = Math.max(0, Math.floor((box.cx - box.aabbHalfW - reach - x0) / cell));
    const c1 = Math.min(cols - 1, Math.floor((box.cx + box.aabbHalfW + reach - x0) / cell));
    const r0 = Math.max(0, Math.floor((box.cz - box.aabbHalfD - reach - z0) / cell));
    const r1 = Math.min(rows - 1, Math.floor((box.cz + box.aabbHalfD + reach - z0) / cell));
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        const index = row * cols + col;
        const distance = boxDistance(box, x0 + (col + 0.5) * cell, z0 + (row + 0.5) * cell);
        if (distance < clear[index]!) clear[index] = distance;
      }
    }
  }

  // Every doorway is a way through: its clear span square to its wall and out
  // past the faces, so any route through it is seen crossing it, and its
  // middle line even where the item is wider than the gap.
  for (const item of floor.items) {
    if (item.type !== 'door' || !item.position) continue;
    const onPartition = interiorWalls.some((wall) => segmentDistance(item.position!.x, item.position!.z, wall.x1, wall.z1, wall.x2, wall.z2) <= 0.4);
    const door = doorwayOf(item, onPartition ? INTERIOR_WALL_THICKNESS / 2 : 0.1);
    const index = grid.doors.length;
    grid.doors.push(door);
    const reach = door.wallHalf + radius + 2 * cell;
    const [from, to] = doorWalkSpan(item);
    const half = (to - from) / 2;
    // The door's own x axis: along the wall.
    const ux = door.nz;
    const uz = -door.nx;
    const extent = half + reach;
    const c0 = Math.max(0, Math.floor((door.x - extent - x0) / cell));
    const c1 = Math.min(cols - 1, Math.floor((door.x + extent - x0) / cell));
    const r0 = Math.max(0, Math.floor((door.z - extent - z0) / cell));
    const r1 = Math.min(rows - 1, Math.floor((door.z + extent - z0) / cell));
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        const at = row * cols + col;
        const dx = x0 + (col + 0.5) * cell - door.x;
        const dz = z0 + (row + 0.5) * cell - door.z;
        const across = Math.abs(dx * door.nx + dz * door.nz);
        if (Math.abs(dx * ux + dz * uz) > half || across > reach) continue;
        if (grid.clear[at]! < SOLID_CLEARANCE) continue;
        grid.doorway[at] = index + 1;
        if (across <= door.wallHalf + cell) grid.inGap[at] = 1;
      }
    }
    for (const sign of [1, -1]) {
      for (let s = 0; s <= reach; s += cell / 2) {
        const at = cellIndex(grid, door.x + door.nx * s * sign, door.z + door.nz * s * sign);
        if (at < 0) break;
        if (grid.clear[at]! <= 1e-6) break;
        grid.doorway[at] = index + 1;
        if (s <= door.wallHalf + cell) grid.inGap[at] = 1;
      }
    }
  }
  // Each door's verdict, before any route is searched: the search pays for a bad door.
  const ceiling = storeyHeight(floor);
  for (const door of grid.doors) {
    door.verdict = doorVerdict(carries, door.item, [depthInFront(grid, building, door, 1), depthInFront(grid, building, door, -1)], ceiling);
  }
  return grid;
}

function segmentDistance(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lengthSq = dx * dx + dz * dz;
  const t = lengthSq > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lengthSq)) : 0;
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}

function passable(grid: Grid, index: number): boolean {
  return grid.doorway[index]! > 0 || grid.clear[index]! >= SOLID_CLEARANCE;
}

function cellCost(grid: Grid, index: number, radius: number): number {
  const door = grid.doorway[index]!;
  if (door > 0) {
    if (grid.inGap[index] !== 1) return 1;
    const level = grid.doors[door - 1]!.verdict.level;
    return level === 'blocked' ? BLOCKED_DOOR_COST : level === 'tight' ? TIGHT_DOOR_COST : 1;
  }
  return grid.clear[index]! >= radius ? 1 : NARROW_COST;
}

/** The passable cell nearest a point, breadth-first; -1 when there's none near. */
function nearestPassable(grid: Grid, x: number, z: number, radius: number): number {
  const start = cellIndex(grid, Math.min(Math.max(x, grid.x0), grid.x0 + grid.cols * grid.cell - 1e-6), Math.min(Math.max(z, grid.z0), grid.z0 + grid.rows * grid.cell - 1e-6));
  if (start < 0) return -1;
  const limit = Math.ceil(1.5 / grid.cell);
  let best = -1;
  let bestScore = Infinity;
  const startCol = start % grid.cols;
  const startRow = Math.floor(start / grid.cols);
  for (let dr = -limit; dr <= limit; dr++) {
    for (let dc = -limit; dc <= limit; dc++) {
      const col = startCol + dc;
      const row = startRow + dr;
      if (col < 0 || row < 0 || col >= grid.cols || row >= grid.rows) continue;
      const index = row * grid.cols + col;
      if (!passable(grid, index)) continue;
      // A cell the item stands in whole beats a closer narrow one.
      const score = Math.hypot(dc, dr) + (cellCost(grid, index, radius) > 1 ? limit * 2 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = index;
      }
    }
  }
  return best;
}

const DC = [1, -1, 0, 0, 1, 1, -1, -1] as const;
const DR = [0, 0, 1, -1, 1, -1, 1, -1] as const;

/** Weighted A* on the grid: the cells of the cheapest route, start first, or null. */
function route(grid: Grid, start: number, goal: number, radius: number): { cells: number[]; cost: number } | null {
  const n = grid.cols * grid.rows;
  const g = new Float32Array(n).fill(Infinity);
  const parent = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const heap: number[] = [];
  const f = new Float32Array(n);
  const goalCol = goal % grid.cols;
  const goalRow = Math.floor(goal / grid.cols);
  const h = (index: number): number => {
    const dx = Math.abs((index % grid.cols) - goalCol);
    const dz = Math.abs(Math.floor(index / grid.cols) - goalRow);
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
  };
  const push = (index: number): void => {
    heap.push(index);
    let i = heap.length - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (f[heap[up]!]! <= f[heap[i]!]!) break;
      [heap[up], heap[i]] = [heap[i]!, heap[up]!];
      i = up;
    }
  };
  const pop = (): number => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && f[heap[l]!]! < f[heap[m]!]!) m = l;
        if (r < heap.length && f[heap[r]!]! < f[heap[m]!]!) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i]!, heap[m]!];
        i = m;
      }
    }
    return top;
  };
  g[start] = 0;
  f[start] = h(start);
  push(start);
  while (heap.length > 0) {
    const current = pop();
    if (closed[current]) continue;
    closed[current] = 1;
    if (current === goal) break;
    const col = current % grid.cols;
    const row = Math.floor(current / grid.cols);
    for (let k = 0; k < 8; k++) {
      const nc = col + DC[k]!;
      const nr = row + DR[k]!;
      if (nc < 0 || nr < 0 || nc >= grid.cols || nr >= grid.rows) continue;
      const next = nr * grid.cols + nc;
      if (closed[next] || !passable(grid, next)) continue;
      // No corner cutting past a solid cell.
      if (k >= 4 && (!passable(grid, row * grid.cols + nc) || !passable(grid, nr * grid.cols + col))) continue;
      const step = (k >= 4 ? Math.SQRT2 : 1) * cellCost(grid, next, radius);
      const cost = g[current]! + step;
      if (cost >= g[next]!) continue;
      g[next] = cost;
      parent[next] = current;
      f[next] = cost + h(next);
      push(next);
    }
  }
  if (!closed[goal]) return null;
  const cells: number[] = [];
  for (let at = goal; at >= 0; at = parent[at]!) cells.push(at);
  cells.reverse();
  return { cells, cost: g[goal]! };
}

/** Whether a straight line stays on cells the item fits in whole: for drawing the route short. */
function lineClear(grid: Grid, ax: number, az: number, bx: number, bz: number, radius: number): boolean {
  const samples = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (grid.cell * 0.5)));
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const at = cellIndex(grid, ax + (bx - ax) * t, az + (bz - az) * t);
    if (at < 0 || !passable(grid, at) || (grid.doorway[at] === 0 && grid.clear[at]! < radius)) return false;
  }
  return true;
}

/** The route's cells as a short polyline: through every doorway and pinch it passes. */
function polyline(grid: Grid, cells: readonly number[], keep: ReadonlySet<number>, radius: number): Array<[number, number]> {
  const points: Array<[number, number]> = [];
  if (cells.length === 0) return points;
  let anchor = 0;
  points.push([cellX(grid, cells[0]!), cellZ(grid, cells[0]!)]);
  while (anchor < cells.length - 1) {
    let reach = anchor + 1;
    for (let probe = anchor + 2; probe < cells.length; probe++) {
      if (keep.has(probe - 1)) break;
      if (!lineClear(grid, cellX(grid, cells[anchor]!), cellZ(grid, cells[anchor]!), cellX(grid, cells[probe]!), cellZ(grid, cells[probe]!), radius)) break;
      reach = probe;
    }
    points.push([cellX(grid, cells[reach]!), cellZ(grid, cells[reach]!)]);
    anchor = reach;
  }
  return points;
}

// ── the checks ───────────────────────────────────────────────────────────

/** Whether a point is solid for the turn: a wall, a stair, a hole, or a drop past the walls upstairs. */
function solidAt(grid: Grid, building: DeliveryBuilding, x: number, z: number): boolean {
  if (!grid.outsideOpen && !isInsideBuilding({ width: building.width, height: building.height, cutout: building.cutout }, x, z)) return true;
  return grid.colliders.some((box) => Math.abs(x - box.cx) <= box.aabbHalfW && Math.abs(z - box.cz) <= box.aabbHalfD && boxDistance(box, x, z) <= 0);
}

/** The room in front of a doorway on one side (m), from the wall's face to what stands opposite. */
function depthInFront(grid: Grid, building: DeliveryBuilding, door: Doorway, sign: 1 | -1): number {
  const start = door.wallHalf + DEPTH_STEP;
  for (let s = start; s <= MAX_DEPTH; s += DEPTH_STEP) {
    if (solidAt(grid, building, door.x + door.nx * s * sign, door.z + door.nz * s * sign)) return Math.max(0, s - door.wallHalf);
  }
  return MAX_DEPTH;
}

/**
 * A door's clear opening (m): the passable part inside its frame, and how
 * much of that its open leaves take (a leaf can come off its hinges on the day).
 */
export function doorClearance(item: FurnitureItem): { width: number; height: number; leaf: number } {
  const [from, to] = doorWalkSpan(item);
  // A narrowed span is measured inside the frame already, except the side lights' leaf.
  const frames = doorWalkNarrowed(item) && item.openingStyle !== 'sidelights' ? 0 : 2 * DOOR_FRAME;
  return {
    width: Math.max(0, to - from - frames),
    height: Math.max(0, item.height - DOOR_FRAME),
    leaf: doorLeafSpans(item).length * LEAF_THICKNESS,
  };
}

type Verdict = { level: 'clear' | 'tight' } | { level: 'blocked'; reason: DeliveryReason; need?: number; have?: number };

/** Whether the item, carried `carry`, turns from a space `depth` deep in front of an opening `width` wide. */
function turnLevel(carry: Carry, depth: number, width: number, ceiling: number): 'clear' | 'tight' | 'blocked' {
  if (depth >= carry.along + TIGHT_SPARE) return 'clear';
  const corner = cornerLength(depth, width, carry.across);
  if (carry.along <= corner - TIGHT_SPARE) return 'clear';
  if (carry.along <= corner - PASS_MARGIN) return 'tight';
  // Stood on end, turned and tipped through: possible where it stands up and its footprint turns.
  if (carry.along + TIGHT_SPARE <= ceiling && depth >= Math.hypot(carry.across, carry.up) * 0.75) return 'tight';
  return 'blocked';
}

function doorVerdict(carries: readonly Carry[], door: FurnitureItem, depths: [number, number], ceiling: number): Verdict {
  const { width, height, leaf } = doorClearance(door);
  let best: 'clear' | 'tight' | null = null;
  let throughAtAll = false;
  let turnRoom = Infinity;
  for (const carry of carries) {
    // A tilt is measured to the millimetre, so within the margin it is "tight", never blocked.
    const margin = carry.tilted ? 0 : PASS_MARGIN;
    if (carry.across + margin > width || carry.up + margin > height) continue;
    throughAtAll = true;
    // An open leaf stands in the opening: it may have to come off its hinges, so that much spare is only tight.
    const spare = Math.min(width - leaf - carry.across, height - carry.up);
    const sides = [turnLevel(carry, depths[0], width, ceiling), turnLevel(carry, depths[1], width, ceiling)];
    if (sides.includes('blocked')) {
      turnRoom = Math.min(turnRoom, ...depths.filter((_, i) => sides[i] === 'blocked'));
      continue;
    }
    const level = carry.tilted || spare < TIGHT_SPARE || sides.includes('tight') ? 'tight' : 'clear';
    if (level === 'clear') return { level };
    best = 'tight';
  }
  if (best) return { level: best };
  if (throughAtAll) return { level: 'blocked', reason: 'door-turn', have: turnRoom };
  // Too narrow every way, or wide enough on some side but too low then.
  // What it needs is the item and a hand either side.
  const fitsAcross = carries.filter((carry) => carry.across + PASS_MARGIN <= width);
  if (fitsAcross.length > 0) {
    return { level: 'blocked', reason: 'door-height', need: Math.min(...fitsAcross.map((carry) => carry.up)) + PASS_MARGIN, have: height };
  }
  return { level: 'blocked', reason: 'door-width', need: Math.min(...carries.map((carry) => carry.across)) + PASS_MARGIN, have: width };
}

interface StairShape {
  item: FurnitureItem;
  /** The flight's clear width (m). */
  width: number;
  winder: boolean;
  /** Tangent of the pitch. */
  pitch: number;
  /** Foot (on its storey) and arrival (on the one above), world x, z. */
  foot: [number, number];
  arrival: [number, number];
}

function stairShape(building: DeliveryBuilding, floorIndex: number, item: FurnitureItem): StairShape {
  const floor = building.floors[floorIndex]!;
  const rise = stairRise(item, floor);
  const steps = stairSteps(item, rise);
  const winder = winderLayout(item);
  const toWorld = stairToWorld(item, item.position!);
  const hw = item.width / 2;
  const hd = item.depth / 2;
  const stepRise = rise / Math.max(1, steps.length);
  let foot: [number, number];
  let arrival: [number, number];
  let going: number;
  if (winder) {
    going = winder.going;
    const returnTop = Math.min(...steps[steps.length - 1]!.outline.map(([, z]) => z));
    foot = toWorld(-hw / 2, -hd - 0.35);
    arrival = toWorld(hw / 2, returnTop - 0.45);
  } else {
    going = item.depth / Math.max(1, steps.length);
    foot = toWorld(0, -hd - 0.35);
    arrival = toWorld(0, hd + 0.45);
  }
  return { item, width: Math.max(0, (winder ? hw : item.width) - STAIR_RAIL), winder: winder !== null, pitch: going > 0 ? stepRise / going : 1, foot, arrival };
}

function stairVerdict(carries: readonly Carry[], stair: StairShape, building: DeliveryBuilding, floorIndex: number): Verdict {
  const headroom = floorStairHeadroom(stair.item, building, floorIndex);
  const vertical = headroom ? headroom.clearance : storeyHeight(building.floors[floorIndex + 1]);
  // Square to the pitch, which is what the carried item's thickness meets.
  const square = vertical / Math.sqrt(1 + stair.pitch * stair.pitch);
  const margin = (carry: Carry): number => (carry.tilted ? 0 : PASS_MARGIN);
  const across = carries.filter((carry) => carry.across + margin(carry) <= stair.width);
  if (across.length === 0) return { level: 'blocked', reason: 'stair-width', need: Math.min(...carries.map((c) => c.across)) + PASS_MARGIN, have: stair.width };
  const through = across.filter((carry) => carry.up + margin(carry) <= square);
  if (through.length === 0) return { level: 'blocked', reason: 'stair-headroom', need: Math.min(...across.map((c) => c.up)) + PASS_MARGIN, have: square };
  let best: 'clear' | 'tight' | null = null;
  for (const carry of through) {
    let level: 'clear' | 'tight' = carry.tilted || stair.width - carry.across < TIGHT_SPARE || square - carry.up < TIGHT_SPARE ? 'tight' : 'clear';
    if (stair.winder) {
      // Two right-angle turns round the newel, flat: the rise only helps, so this is the safe side.
      const corner = cornerLength(stair.width, stair.width, carry.across);
      if (carry.along > corner - PASS_MARGIN) continue;
      if (carry.along > corner - TIGHT_SPARE) level = 'tight';
    }
    if (level === 'clear') return { level };
    best = 'tight';
  }
  return best ? { level: best } : { level: 'blocked', reason: 'stair-turn' };
}

// ── the route ────────────────────────────────────────────────────────────

/** The way in: the porch's door, else the outside door on the street (north) side first. */
function frontDoor(building: DeliveryBuilding, floorIndex: number): { door: Doorway; out: [number, number] } | null {
  const floor = building.floors[floorIndex];
  if (!floor) return null;
  const footprint = { width: building.width, height: building.height, cutout: building.cutout };
  const porch = entrancePlanOutline(building, floorIndex);
  const indoors = (x: number, z: number): boolean =>
    isInsideBuilding(footprint, x, z) && !(porch !== null && x > porch.x0 && x < porch.x1 && z >= porch.frontZ && z < porch.backZ);
  let best: { door: Doorway; out: [number, number]; score: number } | null = null;
  for (const item of floor.items) {
    if (item.type !== 'door' || !item.position) continue;
    const door = doorwayOf(item, 0.1);
    const ahead = indoors(door.x + door.nx * 0.6, door.z + door.nz * 0.6);
    const behind = indoors(door.x - door.nx * 0.6, door.z - door.nz * 0.6);
    if (ahead === behind) continue;
    const out: [number, number] = behind ? [door.nx, door.nz] : [-door.nx, -door.nz];
    // The porch's door first, then facing the street (−z), then the one nearest the middle.
    const score = (item.id === ENTRANCE_DOOR_ID ? -100 : 0) + out[1] * 10 + Math.abs(door.x) * 0.01;
    if (!best || score < best.score) best = { door, out, score };
  }
  return best ? { door: best.door, out: best.out } : null;
}

/** The storey the house is entered on: the porch's, else the ground storey. */
function entryStorey(building: DeliveryBuilding): number {
  const index = building.floors.findIndex((floor) => floor.items.some((item) => item.id === ENTRANCE_DOOR_ID));
  return index >= 0 ? index : 0;
}

interface Leg {
  grid: Grid;
  cells: number[];
}

/** The route in order: a storey's leg, or a spot found between legs (stairs, nowhere to go). */
type Step = { leg: Leg } | { spot: DeliverySpot; level: 'tight' | 'blocked' };

/**
 * Check carrying an item in, from the front door to where it stands. Builds
 * a grid per storey on the way: for a button press, not per frame.
 */
export function checkDelivery(building: DeliveryBuilding, itemId: string): DeliveryResult {
  const floorIndex = building.floors.findIndex((floor) => floor.items.some((item) => item.id === itemId));
  const item = building.floors[floorIndex]?.items.find((candidate) => candidate.id === itemId);
  if (!item || !deliveryCandidate(item, building)) return { status: 'not-applicable' };
  const entry = entryStorey(building);
  const front = frontDoor(building, entry);
  if (!front) return { status: 'no-door' };

  const carries = carryOrientations(item);
  const radius = Math.min(item.width, item.depth, item.height) / 2;
  const grids = new Map<number, Grid>();
  const gridOf = (index: number): Grid => {
    let grid = grids.get(index);
    if (!grid) {
      grid = buildGrid(building, index, index === entry, radius, carries);
      grids.set(index, grid);
    }
    return grid;
  };

  const steps: Step[] = [];
  const nowhere = (index: number, x: number, z: number, reason: DeliveryReason): DeliveryResult => {
    steps.push({ spot: { floorIndex: index, floorId: building.floors[index]!.id, x, z, kind: 'nowhere', reason }, level: 'blocked' });
    return finish(building, steps, radius, doorstep);
  };

  // Shut off by walls: the route goes as near as it can, and the mark stands
  // on the shut-off side, at its edge nearest where the route ends.
  const closedOff = (grid: Grid, from: [number, number], to: [number, number]): DeliveryResult => {
    const footprint = { width: building.width, height: building.height, cutout: building.cutout };
    const edge = nearestApproach(grid, from, to, radius, (x, z) => isInsideBuilding(footprint, x, z));
    if (edge.leg) steps.push({ leg: { grid, cells: edge.leg } });
    return nowhere(grid.floorIndex, edge.mark[0], edge.mark[1], 'no-way');
  };

  // The search starts out on the path; the route is drawn from the doorstep.
  const doorstep: [number, number] = [front.door.x + front.out[0] * (front.door.wallHalf + 0.3), front.door.z + front.out[1] * (front.door.wallHalf + 0.3)];
  const reach = front.door.wallHalf + radius + 0.4;
  let at: [number, number] = [front.door.x + front.out[0] * reach, front.door.z + front.out[1] * reach];
  let current = entry;
  // Up (or down) the stairs, storey by storey, then to the item's spot.
  while (current !== floorIndex) {
    const upward = floorIndex > current;
    const stairsFloor = upward ? current : current - 1;
    const grid = gridOf(current);
    const stairs = (building.floors[stairsFloor]?.items ?? []).filter((candidate) => candidate.type === 'stairs' && candidate.position);
    // A flight the item likely won't take comes last; then the cheapest way to it.
    let chosen: { leg: Leg; stair: StairShape; cost: number; verdict: Verdict } | null = null;
    const rank = (verdict: Verdict, cost: number): number => (verdict.level === 'blocked' ? 1e9 : 0) + cost;
    for (const stair of stairs) {
      const shape = stairShape(building, stairsFloor, stair);
      const leg = legBetween(grid, at, upward ? shape.foot : shape.arrival, radius);
      if (!leg) continue;
      const verdict = stairVerdict(carries, shape, building, stairsFloor);
      if (!chosen || rank(verdict, leg.cost) < rank(chosen.verdict, chosen.cost)) chosen = { leg: { grid, cells: leg.cells }, stair: shape, cost: leg.cost, verdict };
    }
    if (!chosen) {
      if (stairs.length === 0) return nowhere(current, at[0], at[1], 'no-stairs');
      const first = stairShape(building, stairsFloor, stairs[0]!);
      return closedOff(grid, at, upward ? first.foot : first.arrival);
    }
    steps.push({ leg: chosen.leg });
    const verdict = chosen.verdict;
    if (verdict.level !== 'clear') {
      const stair = chosen.stair.item;
      steps.push({
        spot: {
          floorIndex: stairsFloor,
          floorId: building.floors[stairsFloor]!.id,
          x: stair.position!.x,
          z: stair.position!.z,
          kind: 'stairs',
          reason: verdict.level === 'blocked' ? verdict.reason : 'stair-width',
          itemId: stair.id,
          ...(verdict.level === 'blocked' && verdict.need !== undefined ? { need: verdict.need } : {}),
          ...(verdict.level === 'blocked' && verdict.have !== undefined ? { have: verdict.have } : {}),
        },
        level: verdict.level,
      });
    }
    at = upward ? chosen.stair.arrival : chosen.stair.foot;
    current += upward ? 1 : -1;
  }
  const grid = gridOf(current);
  const last = legBetween(grid, at, [item.position!.x, item.position!.z], radius);
  if (!last) return closedOff(grid, at, [item.position!.x, item.position!.z]);
  steps.push({ leg: { grid, cells: last.cells } });
  return finish(building, steps, radius, doorstep);
}

function legBetween(grid: Grid, from: [number, number], to: [number, number], radius: number): { cells: number[]; cost: number } | null {
  const start = nearestPassable(grid, from[0], from[1], radius);
  const goal = nearestPassable(grid, to[0], to[1], radius);
  if (start < 0 || goal < 0) return null;
  return route(grid, start, goal, radius);
}

/** The passable cells joined to `start`, 8-way. */
function component(grid: Grid, start: number): Uint8Array {
  const seen = new Uint8Array(grid.cols * grid.rows);
  if (start < 0) return seen;
  const queue = [start];
  seen[start] = 1;
  while (queue.length > 0) {
    const cell = queue.pop()!;
    const col = cell % grid.cols;
    const row = Math.floor(cell / grid.cols);
    for (let k = 0; k < 8; k++) {
      const nc = col + DC[k]!;
      const nr = row + DR[k]!;
      if (nc < 0 || nr < 0 || nc >= grid.cols || nr >= grid.rows) continue;
      const next = nr * grid.cols + nc;
      if (seen[next] || !passable(grid, next)) continue;
      seen[next] = 1;
      queue.push(next);
    }
  }
  return seen;
}

/**
 * Where the way to a shut-off spot gives out: the route to the reachable
 * cell indoors nearest the spot that the item fits in, and the mark on the
 * spot's side, at the cell of its room nearest that end (the spot itself
 * when it has no room at all).
 */
function nearestApproach(
  grid: Grid,
  from: [number, number],
  to: [number, number],
  radius: number,
  indoors: (x: number, z: number) => boolean
): { leg: number[] | null; mark: [number, number] } {
  const start = nearestPassable(grid, from[0], from[1], radius);
  const goal = nearestPassable(grid, to[0], to[1], radius);
  if (start < 0) return { leg: null, mark: to };
  const near = component(grid, start);
  let end = start;
  let endGap = Infinity;
  for (let cell = 0; cell < near.length; cell++) {
    if (!near[cell] || cellCost(grid, cell, radius) !== 1 || !indoors(cellX(grid, cell), cellZ(grid, cell))) continue;
    const gap = Math.hypot(cellX(grid, cell) - to[0], cellZ(grid, cell) - to[1]);
    if (gap < endGap) {
      endGap = gap;
      end = cell;
    }
  }
  const leg = route(grid, start, end, radius)?.cells ?? null;
  if (goal < 0) return { leg, mark: to };
  const far = component(grid, goal);
  let mark: [number, number] = to;
  let markGap = Infinity;
  for (let cell = 0; cell < far.length; cell++) {
    if (!far[cell]) continue;
    const gap = Math.hypot(cellX(grid, cell) - cellX(grid, end), cellZ(grid, cell) - cellZ(grid, end));
    if (gap < markGap) {
      markGap = gap;
      mark = [cellX(grid, cell), cellZ(grid, cell)];
    }
  }
  return { leg, mark };
}

/**
 * Walk the route in order: each doorway a leg crosses is checked, each run
 * of cells narrower than the item is a passage pinch, and the spots found
 * between legs (the stairs) keep their place. The first blocked spot is the pinch.
 */
function finish(
  building: DeliveryBuilding,
  steps: readonly Step[],
  radius: number,
  doorstep: [number, number]
): DeliveryResult {
  const ordered: Array<{ spot: DeliverySpot; level: 'tight' | 'blocked' }> = [];
  const drawn: DeliveryLeg[] = [];
  for (const step of steps) {
    if (!('leg' in step)) {
      ordered.push(step);
      continue;
    }
    const { grid, cells } = step.leg;
    const floor = building.floors[grid.floorIndex]!;
    const keep = new Set<number>();
    let narrow = false;
    // The doorway region the route is in, the side it came in on, and where.
    let run = 0;
    let runSide = 0;
    let runAt = 0;
    const side = (door: Doorway, cell: number): number => Math.sign((cellX(grid, cell) - door.x) * door.nx + (cellZ(grid, cell) - door.z) * door.nz) || 1;
    // A doorway counts when the route comes out on its other side, not when it only passes in front of it.
    const leave = (lastCell: number): void => {
      if (run === 0) return;
      const doorway = grid.doors[run - 1]!;
      run = 0;
      if (side(doorway, lastCell) === runSide) return;
      keep.add(runAt);
      const verdict = doorway.verdict;
      if (verdict.level === 'clear') return;
      ordered.push({
        spot: {
          floorIndex: grid.floorIndex,
          floorId: floor.id,
          x: doorway.x,
          z: doorway.z,
          kind: 'door',
          reason: verdict.level === 'blocked' ? verdict.reason : 'door-width',
          itemId: doorway.item.id,
          ...(verdict.level === 'blocked' && verdict.need !== undefined ? { need: verdict.need } : {}),
          ...(verdict.level === 'blocked' && verdict.have !== undefined && Number.isFinite(verdict.have) ? { have: verdict.have } : {}),
        },
        level: verdict.level,
      });
    };
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i]!;
      const door = grid.doorway[cell]!;
      if (door !== run) {
        leave(cells[i - 1] ?? cell);
        if (door > 0) {
          run = door;
          runSide = side(grid.doors[door - 1]!, cell);
          runAt = i;
        }
      }
      const tooNarrow = door === 0 && grid.clear[cell]! < radius;
      if (tooNarrow && !narrow) {
        keep.add(i);
        ordered.push({
          spot: { floorIndex: grid.floorIndex, floorId: floor.id, x: cellX(grid, cell), z: cellZ(grid, cell), kind: 'passage', reason: 'passage', need: radius * 2 + PASS_MARGIN, have: grid.clear[cell]! * 2 },
          level: 'blocked',
        });
      }
      narrow = tooNarrow;
    }
    leave(cells[cells.length - 1] ?? 0);
    const points = polyline(grid, cells, keep, radius);
    if (drawn.length === 0 && points.length > 0) points[0] = doorstep;
    drawn.push({ floorIndex: grid.floorIndex, floorId: floor.id, points });
  }
  const pinchAt = ordered.findIndex((entry) => entry.level === 'blocked');
  const before = pinchAt >= 0 ? ordered.slice(0, pinchAt) : ordered;
  const tight = before.filter((entry) => entry.level === 'tight').map((entry) => entry.spot);
  if (pinchAt >= 0) return { status: 'pinch', legs: drawn, tight, pinch: ordered[pinchAt]!.spot };
  return { status: 'fits', legs: drawn, tight };
}
