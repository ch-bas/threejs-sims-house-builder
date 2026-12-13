/**
 * #1207: the delivery. When a run of garden pieces is bought (a fence, a
 * hedge, stepping stones) with the walkers on, a delivery person in work
 * clothes walks in from the street to a door of the house, sets a parcel
 * down, knocks, waits a moment and walks back out. A small moment on the
 * existing systems: the way is the lot's nav grid (`lib/npc-path`, the
 * whole lot as a visitor's, `gardenNavInput`: fences and hedges are walked
 * round, through a gap; on a slope the feet follow the ground), and nothing
 * is kept: the house doesn't change and no UI shows. No door to the
 * outside, or no way to one: no delivery. Pure: the route, the pose at a
 * time and the knock; hooks/use-delivery-visit draws it, loading this
 * module only when a delivery comes; the request is lib/delivery-request.
 */

import { floorKeepOut } from './floor-keep-out';
import { groundLot } from './grounds';
import { type NpcBuilding, gardenNavInput } from './npc-garden';
import { MAX_PATH_POINTS, type NpcDoorway, buildNpcNav, cellAt, cellX, cellZ, findNpcPath, isOutdoorCell, nearestFreeCell, npcGroundY } from './npc-path';
import type { Vec2 } from './types';

/** Walking pace (m/s): a brisk walk. */
export const DELIVERY_SPEED = 1.15;
/** How long it stands at the door knocking (s): `knockClipTime`'s reach, three knocks and the hand back. */
export const DELIVERY_KNOCK = 2.4;
/** Then how long it waits at the door (s) before turning back. */
export const DELIVERY_WAIT = 1.4;
/** How far out from the lot's front edge (m) it starts: on the pavement. */
const STREET_STEP = 0.8;
/** How far apart (m) the ways in from the street are tried, out from the door. */
const TRY_STEP = 0.6;
/** On a pavement frontage the door opens onto the pavement: it comes along it from this far to one side (m). */
const PAVEMENT_RUN = 4;
/**
 * Where it stands to knock: this far out from the door (m). The knock
 * (`knockClipTime`) brings the wrist 0.6 m and the knuckles 0.75 m ahead of the hips at chest height, so
 * the knuckles stop just short of the leaf (its face 3 cm out from the door line).
 */
export const DOOR_STEP = 0.8;
/** Where the parcel is set down: this far out from the door and to the knocking hand's side (m). */
const PARCEL_OUT = 0.3;
const PARCEL_SIDE = 0.35;

/** The way from the street to the door (`points`, street first), and the ground under it. */
export interface DeliveryRoute {
  points: readonly Vec2[];
  /** Feet height at a point, relative to the ground storey's floor. */
  groundAt: (x: number, z: number) => number;
  /** Its length (m). */
  length: number;
  /** Which way it faces at the door, knocking (radians about y; the avatars face +z at 0). */
  facing: number;
  /** Where the parcel is set down, on the ground by the door. */
  parcel: Vec2;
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

/** The doors to try, the front ones (facing the street, -z) nearest the middle first, then the rest nearest the street. */
function doorsToTry(doorways: readonly NpcDoorway[]): NpcDoorway[] {
  const front = (door: NpcDoorway) => door.nz < -0.5;
  return [...doorways].sort((a, b) => {
    if (front(a) !== front(b)) return front(a) ? -1 : 1;
    return front(a) ? Math.abs(a.x) - Math.abs(b.x) : a.z - b.z;
  });
}

/** Where it knocks at a door (`DOOR_STEP` out), which way it faces, and where the parcel goes. */
function atDoor(door: NpcDoorway): { knock: Vec2; facing: number; parcel: Vec2 } {
  const facing = Math.atan2(-door.nx, -door.nz);
  // The knocking hand is the right; facing `facing`, the right is (-cos, sin) (facing +z, it is -x).
  const rx = -Math.cos(facing);
  const rz = Math.sin(facing);
  return {
    knock: { x: door.x + door.nx * DOOR_STEP, z: door.z + door.nz * DOOR_STEP },
    facing,
    parcel: { x: door.x + door.nx * PARCEL_OUT + rx * PARCEL_SIDE, z: door.z + door.nz * PARCEL_OUT + rz * PARCEL_SIDE },
  };
}

/**
 * The way in from the street to a door of the ground storey: from the
 * pavement in front of the lot to its front edge, then over the lot's nav
 * grid (round fences and hedges, through a gap in them; round the house to
 * a door on a side or at the back), tried from in front of the door
 * outwards. A front door first, nearest the middle; a pavement frontage's
 * front door is come to along the pavement. Null with no ground storey, no
 * door out of it, or no way in to any door (a fence with no gap).
 */
export function deliveryRoute(building: NpcBuilding): DeliveryRoute | null {
  const ground = building.floors[0];
  if (!ground) return null;
  const outdoor = gardenNavInput(building, 0, { anySeat: true, visitor: true });
  if (!outdoor || outdoor.doorways.length === 0) return null;
  const doors = doorsToTry(outdoor.doorways);
  const front = doors[0]!;
  if (building.frontage === 'pavement' && front.nz < -0.5) {
    const { knock, facing, parcel } = atDoor(front);
    const side = front.x <= 0 ? 1 : -1;
    const points = [{ x: knock.x + side * PAVEMENT_RUN, z: knock.z }, knock];
    return { points, groundAt: () => 0, length: routeLength(points), facing, parcel };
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
  const lot = groundLot(building);
  const streetZ = lot.z0 - STREET_STEP;
  const edgeZ = Math.max(nav.outdoor.z0, lot.z0) + nav.outdoor.cellD / 2;
  const groundAt = (x: number, z: number) => npcGroundY(nav, x, z);
  const out = new Float32Array(MAX_PATH_POINTS * 2);
  for (const door of doors) {
    const { knock, facing, parcel } = atDoor(door);
    const goal = nearestFreeCell(nav, knock.x, knock.z);
    if (goal < 0 || !isOutdoorCell(nav, goal)) continue;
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
      // The last step: from the free cell to the door itself.
      if (Math.hypot(points[points.length - 1]!.x - knock.x, points[points.length - 1]!.z - knock.z) > 1e-3) points.push(knock);
      return { points, groundAt, length: routeLength(points), facing, parcel };
    }
  }
  return null;
}

/**
 * What the visit depends on (#1207 review): the footprint, the site, the
 * doors and the garden. A visit whose key changes (a whole-house load, an
 * undo, a resize, a fence moved) ends: its route may cross a wall now.
 */
export function deliverySiteKey(building: NpcBuilding): string {
  const ground = building.floors[0];
  const items = (ground?.items ?? [])
    .filter((item) => item.position && (item.type === 'door' || item.category === 'outdoor'))
    .map((item) => `${item.id}:${item.type}:${item.position!.x}:${item.position!.z}:${item.rotation ?? 0}:${item.width}:${item.depth}`);
  return JSON.stringify([
    building.width,
    building.height,
    building.cutout ?? null,
    building.terrain ?? null,
    building.frontage ?? null,
    building.entrance ?? null,
    building.grounds ?? null,
    building.floors.length > 0 ? null : 'none',
    items,
  ]);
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
 * Where it is `time` seconds in: walking in, at the door (facing it),
 * walking back out the way it came, then done.
 */
export function deliveryPose(route: DeliveryRoute, time: number): DeliveryPose {
  const walk = route.length / DELIVERY_SPEED;
  if (time < walk) return { ...along(route, time * DELIVERY_SPEED), phase: 'in' };
  const last = route.points[route.points.length - 1]!;
  if (time < walk + DELIVERY_KNOCK + DELIVERY_WAIT) return { x: last.x, z: last.z, heading: route.facing, phase: 'door' };
  const back = time - walk - DELIVERY_KNOCK - DELIVERY_WAIT;
  if (back < walk) {
    const at = along(route, route.length - back * DELIVERY_SPEED);
    return { x: at.x, z: at.z, heading: at.heading + Math.PI, phase: 'out' };
  }
  const first = route.points[0]!;
  return { x: first.x, z: first.z, heading: Math.PI, phase: 'done' };
}

/**
 * The `interact` clip's times (s): the right hand low (0.85 m), then
 * reaching ahead and up, at chest height (about 1.2 m, 0.54 m ahead of the
 * hips) at `KNOCK_REACH`, then on overhead, which isn't used.
 */
export const KNOCK_LOW = 2.3;
export const KNOCK_REACH = 2.8;
const KNOCK_BACK = 2.68;
/** The reach and the hand's return (s), and the three knocks' each (s). */
const KNOCK_RAISE = 0.45;
const KNOCK_TAP = 0.3;
export const KNOCKS = 3;

/**
 * The `interact` clip's time `t` seconds into the knock: the hand comes up
 * ahead at chest height, taps the door `KNOCKS` times (out to the reach,
 * back a little) and goes down again; never the clip's overhead end.
 * Lasts `DELIVERY_KNOCK`.
 */
export function knockClipTime(t: number): number {
  const taps = KNOCKS * KNOCK_TAP;
  if (t <= 0) return KNOCK_LOW;
  if (t < KNOCK_RAISE) return KNOCK_LOW + ((KNOCK_REACH - KNOCK_LOW) * t) / KNOCK_RAISE;
  if (t < KNOCK_RAISE + taps) {
    const phase = ((t - KNOCK_RAISE) % KNOCK_TAP) / KNOCK_TAP;
    // Back and out again: a tap lands at each tap's end.
    return KNOCK_REACH - (KNOCK_REACH - KNOCK_BACK) * Math.sin(Math.PI * phase);
  }
  const down = t - KNOCK_RAISE - taps;
  if (down < KNOCK_RAISE) return KNOCK_REACH - ((KNOCK_REACH - KNOCK_LOW) * down) / KNOCK_RAISE;
  return KNOCK_LOW;
}

/** The times (s into the knock) at which a knock lands on the door: for its sound. */
export function knockHits(): number[] {
  return Array.from({ length: KNOCKS }, (_, i) => KNOCK_RAISE + (i + 1) * KNOCK_TAP);
}
