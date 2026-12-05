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
 * stairwell holes, and the shell's outline. From the grid:
 *
 * - each room's largest free circle is its biggest clearance (turning circle);
 * - a narrow room is a corridor: its wall-to-wall width, and the narrowest
 *   pinch furniture leaves along its middle;
 * - the step-free route is a breadth-first search from inside the front door
 *   over the cells a wheelchair fits (the walker grid inflated by the
 *   chair's radius) to a bedroom, a bathroom and a kitchen.
 *
 * Doors are measured from their style: the clear width a hinged leaf leaves
 * open, a sliding door's open part, an archway's whole opening.
 *
 * Rooms come from `floorRooms`, so a storey past the 120-wall cut-off gets
 * no room checks, as it gets no room detection.
 */
import { floorKeepOut, type KeepOutBuilding } from './floor-keep-out';
import { footprintOutline, isInsideBuilding } from './footprint';
import { DOOR_FRAME, doorStyle, doorWalkNarrowed, doorWalkSpan, hasDoorSwing, hasDoubleLeaves, sidelightLeafWidth } from './opening-style';
import { floorRooms, hasTooManyWalls, type DetectedRoom } from './room-detect';
import { classifyRoom, type RoomType } from './room-score';
import { storeyHeight } from './storeys';
import { ENTRANCE_DOOR_ID } from './street';
import { boxCollider, buildWalkColliders, exteriorDoorWall, type WalkCollider } from './walk-collision';
import { itemsInZone, regionShape, zoneContains } from './zones';
import type { FloorLayout, FurnitureItem, RoomLayout, Vec2, WallId } from './types';

export type AccessRuleSetId = 'simple' | 'iso' | 'ada';

/** The widths a rule set asks for, in metres. */
export interface AccessRules {
  /** A door's clear opening. */
  door: number;
  /** A corridor's clear width. */
  corridor: number;
  /** The turning circle's diameter. */
  turning: number;
}

/**
 * Presets, not codes: exact numbers differ between countries and editions.
 * "Simple" is a plain rule of thumb; the ISO-like set follows ISO 21542's
 * usual figures; the ADA-like set the US figures (32 in doors, 36 in
 * routes, a 60 in circle).
 */
export const ACCESS_RULES: Readonly<Record<AccessRuleSetId, AccessRules>> = {
  simple: { door: 0.75, corridor: 0.9, turning: 1.5 },
  iso: { door: 0.8, corridor: 1.2, turning: 1.5 },
  ada: { door: 0.815, corridor: 0.915, turning: 1.525 },
};

export const ACCESS_RULE_SETS: readonly AccessRuleSetId[] = ['simple', 'iso', 'ada'];

export function isAccessRuleSet(value: unknown): value is AccessRuleSetId {
  return typeof value === 'string' && Object.hasOwn(ACCESS_RULES, value);
}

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
/** Rooms smaller than this (m²) are cupboards: no turning circle is asked of them. */
const MIN_TURNING_ROOM_AREA = 2;
/** How far in from a front door the route starts (m), and how far round it a free spot is looked for. */
const ENTRY_STEP = 0.5;
const ENTRY_SEARCH = 0.8;
/** Points a drawn route keeps at most. */
const MAX_ROUTE_POINTS = 240;
const EPSILON = 1e-6;

/** The rooms the step-free route must reach on the entrance storey. */
export const ROUTE_TARGETS: readonly RoomType[] = ['bedroom', 'bathroom', 'kitchen'];

/** What the plan marks for a finding. */
export type AccessMark =
  | { kind: 'span'; a: Vec2; b: Vec2 }
  | { kind: 'circle'; x: number; z: number; r: number; need: number }
  | { kind: 'point'; x: number; z: number };

export type AccessFinding =
  /** A door narrower than the rule. */
  | { id: string; kind: 'door'; itemId: string; width: number; need: number; at: Vec2; mark: AccessMark }
  /** A corridor narrower than the rule: by its walls, or where furniture pinches it. */
  | { id: string; kind: 'corridor'; width: number; need: number; cause: 'walls' | 'furniture'; at: Vec2; mark: AccessMark }
  /** A room without a free turning circle: too small even empty, or furniture in the way. */
  | { id: string; kind: 'turning'; room: RoomType | null; width: number; need: number; cause: 'size' | 'furniture'; at: Vec2; mark: AccessMark }
  /** No room of the kind on the entrance storey. */
  | { id: string; kind: 'routeMissing'; room: RoomType; at: null; mark: null }
  /** A room of the kind, but no step-free way to it from the front door. */
  | { id: string; kind: 'routeBlocked'; room: RoomType; at: Vec2; mark: AccessMark }
  /** No door into the entrance storey from outside. */
  | { id: string; kind: 'noEntrance'; at: null; mark: null }
  /** The front door, but no room for a wheelchair just inside it. */
  | { id: string; kind: 'entranceBlocked'; itemId: string; at: Vec2; mark: AccessMark };

export type AccessFindingKind = AccessFinding['kind'];

/** A step-free route found, from inside the front door to a room. */
export interface AccessRoute {
  room: RoomType;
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
}

/** Distance from a point to a box's surface; 0 inside it. */
function boxDistance(box: WalkCollider, x: number, z: number): number {
  const dx = x - box.cx;
  const dz = z - box.cz;
  const lx = Math.abs(dx * box.ax + dz * box.az) - box.hw;
  const lz = Math.abs(dx * box.bx + dz * box.bz) - box.hd;
  return Math.hypot(Math.max(0, lx), Math.max(0, lz));
}

function segmentDistance(x: number, z: number, a: Vec2, b: Vec2): number {
  const vx = b.x - a.x;
  const vz = b.z - a.z;
  const lengthSquared = vx * vx + vz * vz;
  const t = lengthSquared < 1e-12 ? 0 : Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / lengthSquared));
  return Math.hypot(x - (a.x + t * vx), z - (a.z + t * vz));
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
  const visit = (minX: number, maxX: number, minZ: number, maxZ: number, distance: (x: number, z: number) => number, into: Float32Array[]): void => {
    const colFrom = Math.max(0, Math.floor((minX - CLEAR_CAP - x0) / cell));
    const colTo = Math.min(cols - 1, Math.floor((maxX + CLEAR_CAP - x0) / cell));
    const rowFrom = Math.max(0, Math.floor((minZ - CLEAR_CAP - z0) / cell));
    const rowTo = Math.min(rows - 1, Math.floor((maxZ + CLEAR_CAP - z0) / cell));
    for (let row = rowFrom; row <= rowTo; row++) {
      const z = z0 + (row + 0.5) * cell;
      for (let col = colFrom; col <= colTo; col++) {
        const index = row * cols + col;
        if (into[0]![index] === 0) continue;
        const d = distance(x0 + (col + 0.5) * cell, z);
        for (const grid of into) if (d < grid[index]!) grid[index] = d;
      }
    }
  };
  // The shell's outline (its walls are planes: no thickness), the keep-out,
  // the partitions with their door gaps and the furniture. The structure is
  // measured with every partition whole: a doorway beside a corridor doesn't
  // make the corridor wider.
  const outline = footprintOutline(layout);
  const keepOut: WalkCollider[] = [];
  const passable: WalkCollider[] = [];
  for (const rect of floorKeepOut(layout, floorIndex)) {
    if (rect.cutout) continue;
    keepOut.push(boxCollider((rect.x0 + rect.x1) / 2, (rect.z0 + rect.z1) / 2, rect.x1 - rect.x0, rect.z1 - rect.z0, rect.rotation ?? 0, false));
  }
  const options = { roomWidth: layout.width, roomDepth: layout.height, cutout: layout.cutout, storeyHeight: storeyHeight(floor) };
  for (const box of buildWalkColliders(floor.items, floor.interiorWalls ?? [], options)) {
    if (box.outdoor || (box.bottom !== undefined && box.bottom >= KNEE_CLEARANCE)) continue;
    passable.push(box);
  }
  const wholeWalls = buildWalkColliders([], floor.interiorWalls ?? [], options);
  const structure = clear.slice();
  const visitBox = (box: WalkCollider, into: Float32Array[]): void =>
    visit(box.cx - box.aabbHalfW, box.cx + box.aabbHalfW, box.cz - box.aabbHalfD, box.cz + box.aabbHalfD, (x, z) => boxDistance(box, x, z), into);
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]!;
    const b = outline[(i + 1) % outline.length]!;
    visit(Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.z, b.z), Math.max(a.z, b.z), (x, z) => segmentDistance(x, z, a, b), [clear, structure]);
  }
  for (const box of keepOut) visitBox(box, [clear, structure]);
  for (const box of wholeWalls) visitBox(box, [structure]);
  for (const box of passable) visitBox(box, [clear]);
  return { cols, rows, cell, x0, z0, clear, structure };
}

function cellCentre(grid: ClearanceGrid, index: number): Vec2 {
  return { x: grid.x0 + ((index % grid.cols) + 0.5) * grid.cell, z: grid.z0 + (Math.floor(index / grid.cols) + 0.5) * grid.cell };
}

/** Per cell, the index of the room it lies in, -1 for none. */
function roomLabels(grid: ClearanceGrid, rooms: readonly DetectedRoom[]): Int32Array {
  const labels = new Int32Array(grid.cols * grid.rows).fill(-1);
  rooms.forEach((room, index) => {
    const shape = regionShape(room);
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
  const entranceFloorIndex = entranceStorey(layout);
  const report: AccessReport = {
    rules,
    floorIndex,
    entranceFloorIndex,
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
  const grid = clearanceGrid(layout, floorIndex);
  if (!grid) return report;
  const rooms = floorRooms(layout as KeepOutBuilding, floorIndex);
  const labels = roomLabels(grid, rooms);
  const roomTypes = rooms.map((room) => classifyRoom(itemsInZone(regionShape(room), floor.items)));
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
  // A cell centre may miss the true middle by up to half a cell: give the house the benefit of it.
  const slack = grid.cell / 2;
  rooms.forEach((room, roomIndex) => {
    const entry = best[roomIndex]!;
    if (entry.clearAt < 0) return;
    const wallWidth = 2 * (entry.structure + slack);
    const corridor = wallWidth < CORRIDOR_MAX_WIDTH && room.area >= CORRIDOR_ELONGATION * wallWidth * wallWidth;
    if (corridor) {
      report.corridorsChecked++;
      // Along its middle (the cells nearly as far from both walls as any),
      // the width furniture leaves: the wall-to-wall width less how far the
      // nearest piece stands in from where the wall would be.
      let pinch = wallWidth;
      let pinchAt = entry.clearAt;
      for (let index = 0; index < labels.length; index++) {
        if (labels[index] !== roomIndex || grid.structure[index]! < entry.structure - grid.cell) continue;
        const width = Math.min(wallWidth, wallWidth - (grid.structure[index]! - grid.clear[index]!));
        if (width < pinch) {
          pinch = width;
          pinchAt = index;
        }
      }
      if (pinch + EPSILON >= rules.corridor) return;
      const at = cellCentre(grid, pinchAt);
      // Furniture's doing when it takes more than a grid step off the width the walls leave.
      const cause = pinch < wallWidth - grid.cell ? 'furniture' : 'walls';
      report.findings.push({
        id: `corridor:${roomIndex}`,
        kind: 'corridor',
        width: Math.max(0, pinch),
        need: rules.corridor,
        cause,
        at,
        mark: { kind: 'circle', x: at.x, z: at.z, r: Math.max(0, pinch) / 2, need: rules.corridor },
      });
      return;
    }
    if (room.area < MIN_TURNING_ROOM_AREA) return;
    report.roomsChecked++;
    const diameter = 2 * (entry.clear + slack);
    if (diameter + EPSILON >= rules.turning) return;
    const at = cellCentre(grid, entry.clearAt);
    report.findings.push({
      id: `turning:${roomIndex}`,
      kind: 'turning',
      room: roomTypes[roomIndex] ?? null,
      width: diameter,
      need: rules.turning,
      cause: 2 * (entry.structure + slack) + EPSILON < rules.turning ? 'size' : 'furniture',
      at,
      mark: { kind: 'circle', x: at.x, z: at.z, r: diameter / 2, need: rules.turning },
    });
  });

  if (floorIndex === entranceFloorIndex) checkRoute(layout, floor, grid, rooms, labels, roomTypes, report);
  return report;
}

/** The step-free route from the front door to a room of each target kind. */
function checkRoute(
  layout: RoomLayout,
  floor: FloorLayout,
  grid: ClearanceGrid,
  rooms: readonly DetectedRoom[],
  labels: Int32Array,
  roomTypes: readonly (RoomType | null)[],
  report: AccessReport
): void {
  const entry = frontDoor(layout, floor);
  if (!entry) {
    report.findings.push({ id: 'noEntrance', kind: 'noEntrance', at: null, mark: null });
    return;
  }
  const { door, inward } = entry;
  const inside = { x: door.position.x + inward.x * ENTRY_STEP, z: door.position.z + inward.z * ENTRY_STEP };
  const start = nearestOpenCell(grid, inside, CHAIR_RADIUS, ENTRY_SEARCH);
  if (start < 0) {
    report.findings.push({ id: `entranceBlocked:${door.id}`, kind: 'entranceBlocked', itemId: door.id, at: door.position, mark: { kind: 'point', ...inside } });
    return;
  }
  // No rooms detected (past the cut-off): nothing to route to, and the panel says why.
  if (report.roomsCapped) return;
  const { parent, steps } = reach(grid, start, CHAIR_RADIUS);
  for (const target of ROUTE_TARGETS) {
    const ofKind = rooms.map((_room, index) => index).filter((index) => roomTypes[index] === target);
    if (ofKind.length === 0) {
      report.findings.push({ id: `routeMissing:${target}`, kind: 'routeMissing', room: target, at: null, mark: null });
      continue;
    }
    // The cell of such a room the search reached in the fewest steps.
    let reached = -1;
    for (let index = 0; index < labels.length; index++) {
      const room = labels[index]!;
      if (room < 0 || roomTypes[room] !== target || parent[index] === -2) continue;
      if (reached < 0 || steps[index]! < steps[reached]!) reached = index;
    }
    if (reached >= 0) {
      report.routes.push({ room: target, points: routePoints(grid, parent, reached) });
      continue;
    }
    const anchor = rooms[ofKind[0]!]!.anchor;
    report.findings.push({ id: `routeBlocked:${target}`, kind: 'routeBlocked', room: target, at: anchor, mark: { kind: 'point', x: anchor.x, z: anchor.z } });
  }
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
