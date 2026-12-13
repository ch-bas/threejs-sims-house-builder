/**
 * #1207: the delivery. When a run of garden pieces is bought (a fence, a
 * hedge, stepping stones) with the walkers on, a delivery person in work
 * clothes walks in from the street to the front door, knocks, waits a
 * moment and walks back out. A small moment on the existing systems: the
 * way is the walkers' own lot nav (`lib/npc-path`, so fences and hedges are
 * walked round, through a gap), the door is the move-in's (`frontDoorOf`),
 * and nothing is kept: the house doesn't change and no UI shows. Pure: the
 * route and the pose at a time; hooks/use-delivery-visit draws it, loading
 * this module (and the career's front door) only when a delivery comes;
 * the request is lib/delivery-request.
 */

import { frontDoorOf } from './career/move-in-reveal';
import { floorKeepOut } from './floor-keep-out';
import { groundLot } from './grounds';
import { type NpcBuilding, gardenNavInput } from './npc-garden';
import { MAX_PATH_POINTS, buildNpcNav, cellAt, cellX, cellZ, findNpcPath, isOutdoorCell, nearestFreeCell, npcGroundY } from './npc-path';
import type { Vec2 } from './types';

/** Walking pace (m/s): a brisk walk. */
export const DELIVERY_SPEED = 1.15;
/** How long the knock plays (s): the `interact` clip, cut at 3.2 s. */
export const DELIVERY_KNOCK = 3.2;
/** Then how long it waits at the door (s) before turning back. */
export const DELIVERY_WAIT = 1.4;
/** How far out from the lot's front edge (m) it starts: on the pavement. */
const STREET_STEP = 0.8;
/** How far apart (m) the ways in from the street are tried, out from the door. */
const TRY_STEP = 0.6;
/** On a pavement frontage the door opens onto the pavement: it comes along it from this far to one side (m). */
const PAVEMENT_RUN = 4;
/** Where it stands to knock: this far out from the door's wall line (m). */
const DOOR_STEP = 0.7;

/** The way from the street to the door (`points`, street first), and the ground under it. */
export interface DeliveryRoute {
  points: readonly Vec2[];
  /** Feet height at a point, relative to the ground storey's floor. */
  groundAt: (x: number, z: number) => number;
  /** Its length (m). */
  length: number;
}

/** What it is doing at a time. */
export type DeliveryPhase = 'in' | 'door' | 'out' | 'done';

export interface DeliveryPose {
  x: number;
  z: number;
  /** Rotation about y (radians): the avatars face +z at 0. */
  heading: number;
  phase: DeliveryPhase;
}

function routeLength(points: readonly Vec2[]): number {
  let length = 0;
  for (let i = 1; i < points.length; i++) length += Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.z - points[i - 1]!.z);
  return length;
}

/**
 * The way in from the street to a step outside the front door: from the
 * pavement in front of the lot to its front edge, then the walkers' route
 * on the lot (round fences and hedges, through a gap in them). Tried from
 * in front of the door outwards; null when no way in reaches the door (a
 * fence with no gap) or there is no ground storey. With nothing in the
 * garden it walks straight up; on a pavement frontage the door opens onto
 * the pavement: it comes along it.
 */
export function deliveryRoute(building: NpcBuilding): DeliveryRoute | null {
  const ground = building.floors[0];
  if (!ground) return null;
  const door = frontDoorOf({ height: building.height, floors: [ground], ...(building.entrance ? { entrance: building.entrance } : {}) });
  const knockAt: Vec2 = { x: door.x, z: door.z - DOOR_STEP };
  if (building.frontage === 'pavement') {
    const side = door.x <= 0 ? 1 : -1;
    const points = [{ x: door.x + side * PAVEMENT_RUN, z: knockAt.z }, knockAt];
    return { points, groundAt: () => 0, length: routeLength(points) };
  }
  const lot = groundLot(building);
  const streetZ = lot.z0 - STREET_STEP;
  const outdoor = gardenNavInput(building, 0, { anySeat: true });
  if (!outdoor) {
    // Nothing in the garden (no lot nav): nothing to walk round.
    const points = [{ x: door.x, z: streetZ }, knockAt];
    return { points, groundAt: () => 0, length: routeLength(points) };
  }
  const nav = buildNpcNav({
    items: ground.items,
    interiorWalls: ground.interiorWalls ?? [],
    keepOut: floorKeepOut(building, 0),
    roomWidth: building.width,
    roomDepth: building.height,
    outdoor,
  });
  if (!nav?.outdoor) return null;
  const goal = nearestFreeCell(nav, knockAt.x, knockAt.z);
  if (goal < 0 || !isOutdoorCell(nav, goal)) return null;
  const edgeZ = Math.max(nav.outdoor.z0, lot.z0) + nav.outdoor.cellD / 2;
  const groundAt = (x: number, z: number) => npcGroundY(nav, x, z);
  const out = new Float32Array(MAX_PATH_POINTS * 2);
  for (const sx of tryXs(door.x, nav.outdoor.x0 + nav.outdoor.cellW, nav.outdoor.x1 - nav.outdoor.cellW)) {
    const edge = cellAt(nav, sx, edgeZ);
    if (nav.walkable[edge] !== 1 || !isOutdoorCell(nav, edge)) continue;
    const from = { x: cellX(nav, edge), z: cellZ(nav, edge) };
    const count = findNpcPath(nav, from.x, from.z, goal, out);
    if (count === 0) continue;
    // A route cut short (past MAX_PATH_POINTS) doesn't reach the door.
    if (Math.hypot(out[count * 2 - 2]! - cellX(nav, goal), out[count * 2 - 1]! - cellZ(nav, goal)) > 1e-3) continue;
    const points: Vec2[] = [{ x: from.x, z: streetZ }, from];
    for (let i = 0; i < count; i++) points.push({ x: out[i * 2]!, z: out[i * 2 + 1]! });
    return { points, groundAt, length: routeLength(points) };
  }
  return null;
}

/** The x's to come in at, from in front of the door outwards, alternately each side, within [lo, hi]. */
function tryXs(from: number, lo: number, hi: number): number[] {
  const xs: number[] = [];
  const start = Math.min(hi, Math.max(lo, from));
  for (let i = 0; ; i++) {
    const right = start + i * TRY_STEP;
    const left = start - i * TRY_STEP;
    if (right > hi && left < lo) break;
    if (right <= hi) xs.push(right);
    if (i > 0 && left >= lo) xs.push(left);
  }
  return xs;
}

/** How long the whole visit takes (s). */
export function deliveryDuration(route: DeliveryRoute): number {
  return (2 * route.length) / DELIVERY_SPEED + DELIVERY_KNOCK + DELIVERY_WAIT;
}

/** The point `distance` along the route, and the heading of the leg it is on (walking toward the door). */
function along(route: DeliveryRoute, distance: number): { x: number; z: number; heading: number } {
  const { points } = route;
  let left = Math.max(0, distance);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const leg = Math.hypot(b.x - a.x, b.z - a.z);
    if (leg <= 1e-9) continue;
    const heading = Math.atan2(b.x - a.x, b.z - a.z);
    if (left <= leg || i === points.length - 1) {
      const t = Math.min(1, left / leg);
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, heading };
    }
    left -= leg;
  }
  const last = points[points.length - 1]!;
  return { x: last.x, z: last.z, heading: 0 };
}

/**
 * Where it is `time` seconds in: walking in, at the door (facing it: +z,
 * the house's front wall), walking back out the way it came, then done.
 */
export function deliveryPose(route: DeliveryRoute, time: number): DeliveryPose {
  const walk = route.length / DELIVERY_SPEED;
  if (time < walk) return { ...along(route, time * DELIVERY_SPEED), phase: 'in' };
  const last = route.points[route.points.length - 1]!;
  if (time < walk + DELIVERY_KNOCK + DELIVERY_WAIT) return { x: last.x, z: last.z, heading: 0, phase: 'door' };
  const back = time - walk - DELIVERY_KNOCK - DELIVERY_WAIT;
  if (back < walk) {
    const at = along(route, route.length - back * DELIVERY_SPEED);
    return { x: at.x, z: at.z, heading: at.heading + Math.PI, phase: 'out' };
  }
  const first = route.points[0]!;
  return { x: first.x, z: first.z, heading: Math.PI, phase: 'done' };
}
