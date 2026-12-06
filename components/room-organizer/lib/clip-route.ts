/**
 * The walk clip's route (#1118): through the rooms of one storey, from room
 * to room through the doors, as the residents walk. The rooms come from
 * `floorRooms`, the way between them from the residents' own grid
 * (`lib/npc-path`), so the route never crosses a wall or a sofa. An open
 * plan (one room) walks from its middle to its far end.
 *
 * Pure: no React, no three.js.
 */

import { routeLength } from './clip-plan';
import { floorKeepOut } from './floor-keep-out';
import { buildNpcNav, cellAt, cellX, cellZ, findNpcPath, nearestFreeCell, MAX_PATH_POINTS, type NpcNav } from './npc-path';
import { floorRooms, pointInRing, type DetectedRoom } from './room-detect';
import type { RoomLayout, Vec2 } from './types';

/** At most this many rooms are visited: a 15 s clip has no time for more. */
export const MAX_ROUTE_ROOMS = 6;
/** A route shorter than this (m) is no walk: the clip isn't offered. */
export const MIN_ROUTE_LENGTH = 1.5;

/**
 * The route through storey `floorIndex`'s rooms: points on the floor, in
 * walking order, the first where the walk starts. Null when the storey has
 * nowhere to walk (no free floor, or a route under `MIN_ROUTE_LENGTH`).
 */
export function roomRoute(layout: RoomLayout, floorIndex: number): Vec2[] | null {
  const nav = storeyNav(layout, floorIndex);
  if (!nav) return null;
  const cells = floorRooms(layout, floorIndex)
    .map((room) => nearestFreeCell(nav, room.anchor.x, room.anchor.z))
    .filter((cell, index, all) => cell >= 0 && all.indexOf(cell) === index);
  const route = cells.length >= 2 ? visitRooms(nav, cells) : acrossRoom(nav, cells[0] ?? nav.free[0]!);
  if (!route) return null;
  return routeLength(route) >= MIN_ROUTE_LENGTH ? route : null;
}

/** The residents' grid of a storey, indoors only; null when it has no free floor. */
function storeyNav(layout: RoomLayout, floorIndex: number): NpcNav | null {
  const floor = layout.floors[floorIndex];
  if (!floor) return null;
  const nav = buildNpcNav({
    items: floor.items,
    interiorWalls: floor.interiorWalls ?? [],
    keepOut: floorKeepOut(layout, floorIndex),
    roomWidth: layout.width,
    roomDepth: layout.height,
  });
  return nav && nav.freeCount > 0 ? nav : null;
}

function centre(nav: NpcNav, cell: number): Vec2 {
  return { x: cellX(nav, cell), z: cellZ(nav, cell) };
}

/**
 * From the room nearest the front (the street side, +z), on to the nearest
 * room not yet visited that can be reached, until `MAX_ROUTE_ROOMS`.
 */
function visitRooms(nav: NpcNav, cells: readonly number[]): Vec2[] | null {
  const left = [...cells].sort((a, b) => cellZ(nav, b) - cellZ(nav, a) || cellX(nav, a) - cellX(nav, b));
  const first = left.shift()!;
  const route: Vec2[] = [centre(nav, first)];
  const out = new Float32Array(MAX_PATH_POINTS * 2);
  let at = route[0]!;
  let visited = 1;
  while (left.length > 0 && visited < MAX_ROUTE_ROOMS) {
    left.sort((a, b) => Math.hypot(cellX(nav, a) - at.x, cellZ(nav, a) - at.z) - Math.hypot(cellX(nav, b) - at.x, cellZ(nav, b) - at.z));
    let moved = false;
    for (let i = 0; i < left.length; i++) {
      const count = findNpcPath(nav, at.x, at.z, left[i]!, out);
      if (count === 0) continue;
      for (let p = 0; p < count; p++) route.push({ x: out[p * 2]!, z: out[p * 2 + 1]! });
      at = route[route.length - 1]!;
      left.splice(i, 1);
      visited++;
      moved = true;
      break;
    }
    // The rest is cut off from here (a room with no door): the walk ends.
    if (!moved) break;
  }
  return route.length >= 2 ? route : null;
}

/** One room (an open plan): from its middle to the free floor farthest from it that can be reached. */
function acrossRoom(nav: NpcNav, start: number): Vec2[] | null {
  const from = centre(nav, start);
  let best = -1;
  let bestGap = 0;
  for (let i = 0; i < nav.freeCount; i++) {
    const cell = nav.free[i]!;
    if (nav.region[cell] !== nav.region[start]) continue;
    const gap = Math.hypot(cellX(nav, cell) - from.x, cellZ(nav, cell) - from.z);
    if (gap > bestGap) {
      best = cell;
      bestGap = gap;
    }
  }
  if (best < 0) return null;
  const out = new Float32Array(MAX_PATH_POINTS * 2);
  const count = findNpcPath(nav, from.x, from.z, best, out);
  if (count === 0) return null;
  const route: Vec2[] = [from];
  for (let p = 0; p < count; p++) route.push({ x: out[p * 2]!, z: out[p * 2 + 1]! });
  return route;
}

/** Where a 360° is taken from (#1120), and the way its middle faces. */
export interface PanoramaStand {
  x: number;
  z: number;
  /** Unit direction on the floor. */
  heading: Vec2;
}

/** Directions the open view is measured along: 16 round the eye, so 8 axes. */
const VIEW_DIRECTIONS = 16;

/**
 * Where a 360° stands nearest (`x`, `z`) on storey `floorIndex` (#1120):
 * in the room that holds the point, else the room whose middle is nearest,
 * on the free floor with the most clearance from walls and furniture, and
 * facing along the room's longest open axis (towards its longer half).
 * Null when the storey has no free floor.
 */
export function panoramaStand(layout: RoomLayout, floorIndex: number, x: number, z: number): PanoramaStand | null {
  const nav = storeyNav(layout, floorIndex);
  if (!nav) return null;
  const rooms = floorRooms(layout, floorIndex);
  const inRoom = (room: DetectedRoom, px: number, pz: number) =>
    pointInRing(room.outline, px, pz) && !(room.holes ?? []).some((hole) => pointInRing(hole, px, pz));
  const room =
    rooms.find((candidate) => inRoom(candidate, x, z)) ??
    [...rooms].sort((a, b) => Math.hypot(a.anchor.x - x, a.anchor.z - z) - Math.hypot(b.anchor.x - x, b.anchor.z - z))[0] ??
    null;
  const clearance = clearanceOf(nav);
  let best = -1;
  let bestClear = -1;
  let bestGap = Number.POSITIVE_INFINITY;
  for (let cell = 0; cell < nav.inner; cell++) {
    if (nav.walkable[cell] !== 1) continue;
    const cx = cellX(nav, cell);
    const cz = cellZ(nav, cell);
    if (room && !inRoom(room, cx, cz)) continue;
    const clear = clearance[cell]!;
    const gap = Math.hypot(cx - x, cz - z);
    if (clear > bestClear || (clear === bestClear && gap < bestGap)) {
      best = cell;
      bestClear = clear;
      bestGap = gap;
    }
  }
  if (best < 0) return null;
  const at = centre(nav, best);
  // The view stays in the room: a doorway's line into the next room is not its axis.
  return { ...at, heading: openHeading(nav, at, room ? (px, pz) => inRoom(room, px, pz) : () => true) };
}

/** Per indoor cell, how many cells away the nearest blocked cell or grid edge is (4-neighbour steps). */
function clearanceOf(nav: NpcNav): Int32Array {
  const { cols, rows } = nav;
  const cells = cols * rows;
  const distance = new Int32Array(cells).fill(-1);
  const queue = new Int32Array(cells);
  let head = 0;
  let tail = 0;
  for (let cell = 0; cell < cells; cell++) {
    const col = cell % cols;
    const row = Math.floor(cell / cols);
    if (nav.walkable[cell] !== 1) distance[cell] = 0;
    else if (col === 0 || row === 0 || col === cols - 1 || row === rows - 1) distance[cell] = 1;
    else continue;
    queue[tail++] = cell;
  }
  while (head < tail) {
    const cell = queue[head++]!;
    const col = cell % cols;
    const row = Math.floor(cell / cols);
    const next = [col > 0 ? cell - 1 : -1, col < cols - 1 ? cell + 1 : -1, row > 0 ? cell - cols : -1, row < rows - 1 ? cell + cols : -1];
    for (const other of next) {
      if (other < 0 || distance[other] !== -1) continue;
      distance[other] = distance[cell]! + 1;
      queue[tail++] = other;
    }
  }
  return distance;
}

/** How far (m) the floor stays free, and inside `within`, from `at` along a unit direction. */
function openRun(nav: NpcNav, at: Vec2, dx: number, dz: number, within: (x: number, z: number) => boolean): number {
  const step = Math.min(nav.cellW, nav.cellD) / 2;
  let run = 0;
  for (;;) {
    const x = at.x + dx * (run + step);
    const z = at.z + dz * (run + step);
    if (x < nav.x0 || z < nav.z0 || x >= nav.x0 + nav.cols * nav.cellW || z >= nav.z0 + nav.rows * nav.cellD) return run;
    if (nav.walkable[cellAt(nav, x, z)] !== 1 || !within(x, z)) return run;
    run += step;
  }
}

/** The longest open axis through `at`, facing its longer half. */
function openHeading(nav: NpcNav, at: Vec2, within: (x: number, z: number) => boolean): Vec2 {
  const runs: number[] = [];
  for (let i = 0; i < VIEW_DIRECTIONS; i++) {
    const angle = (i * 2 * Math.PI) / VIEW_DIRECTIONS;
    runs.push(openRun(nav, at, Math.sin(angle), -Math.cos(angle), within));
  }
  let bestAxis = 0;
  let bestLength = -1;
  const half = VIEW_DIRECTIONS / 2;
  for (let i = 0; i < half; i++) {
    const length = runs[i]! + runs[i + half]!;
    if (length > bestLength + 1e-9) {
      bestAxis = i;
      bestLength = length;
    }
  }
  const forward = runs[bestAxis]! >= runs[bestAxis + half]! ? bestAxis : bestAxis + half;
  const angle = (forward * 2 * Math.PI) / VIEW_DIRECTIONS;
  return { x: Math.sin(angle), z: -Math.cos(angle) };
}
