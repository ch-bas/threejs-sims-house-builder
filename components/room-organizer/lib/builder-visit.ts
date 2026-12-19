/**
 * #1207: the builder on site. While the wall tool draws partitions in 3D
 * with the walkers on, a builder in work clothes stands beside the newest
 * wall, knocks on it three times (testing it) and looks round; each new
 * wall brings them to it, and they go when the tool closes or a while
 * after the last wall. A small moment on the existing systems: where they
 * stand is a free cell of the storey's walker grid (`lib/npc-path`, the
 * same items, walls, porch and stairwell keep-out), clear all the way to
 * the wall; nothing is kept and the house doesn't change. Pure: the spot,
 * the knock's timing per skeleton and the wall's key; hooks/use-builder-visit
 * draws it, loading this module only when a builder comes.
 */

import { DELIVERY_KNOCK, DOOR_STEP, knockClipTime, knockHits } from './delivery-visit';
import { floorKeepOut } from './floor-keep-out';
import { NPC_RADIUS, type NpcNav, buildNpcNav, isFreeAt, lineIsFree } from './npc-path';
import { INTERIOR_WALL_THICKNESS } from './opening-snap';
import type { NpcBuilding } from './npc-garden';
import type { Skeleton } from './person-measures';
import type { InteriorWall, Vec2 } from './types';

/** How long (s) the builder stays after the last wall drawn. */
export const BUILDER_LINGER = 20;
/** How far short of the wall's face (m) the knuckles stop. */
const KNUCKLE_GAP = 0.015;
/** The knocking hand is this far to the body's right (m), on both skeletons' takes. */
export const KNOCK_HAND_SIDE = 0.25;
/** Where along the wall (its fraction) a spot is tried, the middle first. */
const ALONG = [0.5, 0.35, 0.65, 0.2, 0.8] as const;

/**
 * The knock on each skeleton's own `interact` take (people-rb.glb holds one
 * per skeleton, recorded apart: the two don't keep time). `clipTime(t)` is
 * the clip's time `t` seconds into the knock, `hits` when each knock lands,
 * `duration` how long it lasts, `reach` how far ahead of the hips (m) the
 * knuckles come at a hit, the body scaled to 1.75 m.
 * - male: the delivery's (lib/delivery-visit `knockClipTime`): the clip's
 *   hand comes up only at its end, so it is driven there, three taps at chest height.
 * - female: the take knocks three times by itself at head height (the
 *   hand up at 0.85 s, taps landing at 1.0, 1.25 and 1.5 s, down by 2.2 s),
 *   so it is played as it is, from 0.1 s.
 */
export interface WallKnock {
  clipTime: (t: number) => number;
  hits: readonly number[];
  duration: number;
  reach: number;
}

const FEMALE_KNOCK_FROM = 0.1;
const FEMALE_KNOCK_LENGTH = 2.2;

const KNOCKS: Readonly<Record<Skeleton, WallKnock>> = {
  male: { clipTime: knockClipTime, hits: knockHits(), duration: DELIVERY_KNOCK, reach: DOOR_STEP - 0.03 },
  female: {
    clipTime: (t) => FEMALE_KNOCK_FROM + Math.min(Math.max(t, 0), FEMALE_KNOCK_LENGTH),
    hits: [1.0, 1.25, 1.5].map((at) => at - FEMALE_KNOCK_FROM),
    duration: FEMALE_KNOCK_LENGTH,
    reach: 0.56,
  },
};

/** The knock a body on `skeleton` plays: by its rig's skeleton, never by its name. */
export function wallKnock(skeleton: Skeleton): WallKnock {
  return KNOCKS[skeleton];
}

/** How far from the wall's line (m) a body on `skeleton` stands to knock on it. */
export function wallStep(skeleton: Skeleton): number {
  return INTERIOR_WALL_THICKNESS / 2 + wallKnock(skeleton).reach + KNUCKLE_GAP;
}

/** Where the builder stands: on the storey, facing the wall (radians about y; the avatars face +z at 0). */
export interface BuilderSpot {
  x: number;
  z: number;
  facing: number;
  /** The wall it stands at, and where that wall was (`wallKey`). */
  wallId: string;
  key: string;
}

/** A wall's id and ends: a move, a resize or an undo changes it. */
export function wallKey(wall: InteriorWall): string {
  return `${wall.id}:${wall.x1},${wall.z1},${wall.x2},${wall.z2}`;
}

/** The key of the wall `id` on the storey now, or null when it is gone. */
export function wallKeyOn(building: NpcBuilding, floorIndex: number, id: string): string | null {
  const wall = (building.floors[floorIndex]?.interiorWalls ?? []).find((candidate) => candidate.id === id);
  return wall ? wallKey(wall) : null;
}

/** The storey's walker grid, indoors only: what the builder must stand clear of. */
function storeyNav(building: NpcBuilding, floorIndex: number): NpcNav | null {
  const floor = building.floors[floorIndex];
  if (!floor) return null;
  return buildNpcNav({
    items: floor.items,
    interiorWalls: floor.interiorWalls ?? [],
    keepOut: floorKeepOut(building, floorIndex),
    roomWidth: building.width,
    roomDepth: building.height,
  });
}

/**
 * Where the builder stands to knock on `wall`: `wallStep` out from it on
 * either side, at its middle or a little along it, on a free cell of the
 * storey's walker grid with a clear line to the wall (no cupboard, no other
 * wall between), the knocking hand still over the wall. The side facing
 * `viewer` (the camera, on the plan) first, so the builder isn't behind
 * the wall. Null when there is nowhere free by it.
 */
export function builderSpot(building: NpcBuilding, floorIndex: number, wall: InteriorWall, skeleton: Skeleton, viewer?: Vec2): BuilderSpot | null {
  const dx = wall.x2 - wall.x1;
  const dz = wall.z2 - wall.z1;
  const length = Math.hypot(dx, dz);
  if (length < 1e-6) return null;
  const nav = storeyNav(building, floorIndex);
  if (!nav) return null;
  const ux = dx / length;
  const uz = dz / length;
  // The wall's normal; sides +1 and -1 along it.
  const nx = -uz;
  const nz = ux;
  const step = wallStep(skeleton);
  const midX = (wall.x1 + wall.x2) / 2;
  const midZ = (wall.z1 + wall.z2) / 2;
  const towardViewer = viewer ? Math.sign((viewer.x - midX) * nx + (viewer.z - midZ) * nz) || 1 : 1;
  const key = wallKey(wall);
  for (const side of [towardViewer, -towardViewer]) {
    // Facing the wall: forward is (sin, cos) = -side · normal; the right hand is (-cos, sin).
    const facing = Math.atan2(-side * nx, -side * nz);
    const rx = -Math.cos(facing);
    const rz = Math.sin(facing);
    for (const along of ALONG) {
      const atX = wall.x1 + dx * along;
      const atZ = wall.z1 + dz * along;
      // The knock lands to the right: it must still be on the wall.
      const handAlong = along * length + (rx * ux + rz * uz) * KNOCK_HAND_SIDE;
      if (handAlong < 0.05 || handAlong > length - 0.05) continue;
      const x = atX + side * nx * step;
      const z = atZ + side * nz * step;
      if (!isFreeAt(nav, x, z)) continue;
      // Towards the wall, as near as a walker's whole cell (0.2 m) can be: nothing in between.
      const near = INTERIOR_WALL_THICKNESS / 2 + NPC_RADIUS + 0.2;
      if (!lineIsFree(nav, x, z, atX + side * nx * near, atZ + side * nz * near)) continue;
      return { x, z, facing, wallId: wall.id, key };
    }
  }
  return null;
}

/** What the builder is doing `t` seconds after coming to a wall. */
export type BuilderPhase = 'knock' | 'look';

export function builderPhase(t: number, knock: WallKnock): BuilderPhase {
  return t < knock.duration ? 'knock' : 'look';
}
