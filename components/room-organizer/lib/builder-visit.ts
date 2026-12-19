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
import { BUILDER_BODY, type Skeleton } from './person-measures';
import type { NpcBuilding } from './npc-garden';
import type { InteriorWall, Vec2 } from './types';

/** How long (s) the builder stays after the last wall drawn. */
export const BUILDER_LINGER = 20;
/** How far short of the wall's face (m) the knuckles stop. */
const KNUCKLE_GAP = 0.015;
/** Where along the wall (its fraction) a spot is tried, the middle first. */
const ALONG = [0.5, 0.35, 0.65, 0.2, 0.8] as const;

/**
 * The knock on each skeleton's own `interact` take (people-rb.glb holds one
 * per skeleton, recorded apart: the two don't keep time). `clipTime(t)` is
 * the clip's time `t` seconds into the knock, `hits` when each knock lands,
 * `duration` how long it lasts, `reach` how far ahead of the hips (m) the
 * knuckles come at a hit and `handSide` how far to the body's right the
 * hand is then, the body scaled to 1.75 m.
 * - male: the delivery's (lib/delivery-visit `knockClipTime`): the clip's
 *   hand comes up only at its end, so it is driven there, three taps at
 *   chest height, the hand 0.31 m to the right.
 * - female: the take knocks three times by itself at head height (the
 *   hand up at 0.85 s, taps landing at 1.0, 1.25 and 1.5 s, down by 2.2 s),
 *   so it is played as it is, from 0.1 s; the hand 0.25 m to the right.
 */
export interface WallKnock {
  clipTime: (t: number) => number;
  hits: readonly number[];
  duration: number;
  reach: number;
  handSide: number;
}

const FEMALE_KNOCK_FROM = 0.1;
const FEMALE_KNOCK_LENGTH = 2.2;

const KNOCKS: Readonly<Record<Skeleton, WallKnock>> = {
  male: { clipTime: knockClipTime, hits: knockHits(), duration: DELIVERY_KNOCK, reach: DOOR_STEP - 0.03, handSide: 0.31 },
  female: {
    clipTime: (t) => FEMALE_KNOCK_FROM + Math.min(Math.max(t, 0), FEMALE_KNOCK_LENGTH),
    hits: [1.0, 1.25, 1.5].map((at) => at - FEMALE_KNOCK_FROM),
    duration: FEMALE_KNOCK_LENGTH,
    reach: 0.56,
    handSide: 0.25,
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

/** The builder as the people model has them: their body, and the knock and step of its rig's skeleton. */
export interface BuilderFigure<B> {
  body: B;
  skeleton: Skeleton;
  knock: WallKnock;
  step: number;
}

/**
 * The builder among `bodies` (the people model's), with the knock of the
 * skeleton their rig is on. Null until the work clothes are in: an everyday
 * body by the wall would be a stranger.
 */
export function builderFigure<B extends { name: string; skeleton: Skeleton }>(bodies: readonly B[]): BuilderFigure<B> | null {
  const body = bodies.find((candidate) => candidate.name === BUILDER_BODY);
  if (!body) return null;
  return { body, skeleton: body.skeleton, knock: wallKnock(body.skeleton), step: wallStep(body.skeleton) };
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

/** The wall's unit direction and normal, and its length. */
function wallFrame(wall: InteriorWall): { ux: number; uz: number; nx: number; nz: number; length: number } {
  const dx = wall.x2 - wall.x1;
  const dz = wall.z2 - wall.z1;
  const length = Math.hypot(dx, dz);
  const ux = length > 0 ? dx / length : 1;
  const uz = length > 0 ? dz / length : 0;
  return { ux, uz, nx: -uz, nz: ux, length };
}

/**
 * Whether a body at (x, z) stands clear to knock on `wall`: on a free cell,
 * and free all the way towards the wall, as near as a walker's whole cell
 * (0.2 m) can be: no cupboard, no other wall in between.
 */
function standsClear(nav: NpcNav, wall: InteriorWall, x: number, z: number): boolean {
  if (!isFreeAt(nav, x, z)) return false;
  const { ux, uz, nx, nz } = wallFrame(wall);
  const along = (x - wall.x1) * ux + (z - wall.z1) * uz;
  const side = Math.sign((x - wall.x1) * nx + (z - wall.z1) * nz) || 1;
  const near = INTERIOR_WALL_THICKNESS / 2 + NPC_RADIUS + 0.2;
  return lineIsFree(nav, x, z, wall.x1 + ux * along + side * nx * near, wall.z1 + uz * along + side * nz * near);
}

/** Whether the plan segments a–b and c–d cross. */
function crosses(ax: number, az: number, bx: number, bz: number, c: Vec2, d: Vec2): boolean {
  const orient = (px: number, pz: number, qx: number, qz: number, rx: number, rz: number) => Math.sign((qx - px) * (rz - pz) - (qz - pz) * (rx - px));
  return orient(ax, az, bx, bz, c.x, c.z) * orient(ax, az, bx, bz, d.x, d.z) < 0 && orient(c.x, c.z, d.x, d.z, ax, az) * orient(c.x, c.z, d.x, d.z, bx, bz) < 0;
}

/** Whether another partition of the storey stands between (x, z) and the viewer on the plan. */
function hiddenFrom(walls: readonly InteriorWall[], own: string, x: number, z: number, viewer: Vec2): boolean {
  return walls.some(
    (other) => other.id !== own && crosses(x, z, viewer.x, viewer.z, { x: other.x1, z: other.z1 }, { x: other.x2, z: other.z2 })
  );
}

/**
 * Where the builder stands to knock on `wall`: `knock`'s step out from it
 * on either side, at its middle or a little along it, standing clear
 * (`standsClear`), the knocking hand still over the wall. The side facing
 * `viewer` (the camera, on the plan) first, so the builder isn't behind the
 * wall, and a spot no other partition hides from the viewer before one
 * that one does. Null when there is nowhere free by it.
 */
export function builderSpot(building: NpcBuilding, floorIndex: number, wall: InteriorWall, skeleton: Skeleton, viewer?: Vec2): BuilderSpot | null {
  const { ux, uz, nx, nz, length } = wallFrame(wall);
  if (length < 1e-6) return null;
  const nav = storeyNav(building, floorIndex);
  if (!nav) return null;
  const walls = building.floors[floorIndex]?.interiorWalls ?? [];
  const { handSide } = wallKnock(skeleton);
  const step = wallStep(skeleton);
  const midX = (wall.x1 + wall.x2) / 2;
  const midZ = (wall.z1 + wall.z2) / 2;
  const towardViewer = viewer ? Math.sign((viewer.x - midX) * nx + (viewer.z - midZ) * nz) || 1 : 1;
  const key = wallKey(wall);
  let hidden: BuilderSpot | null = null;
  for (const side of [towardViewer, -towardViewer]) {
    // Facing the wall: forward is (sin, cos) = -side · normal; the right hand is (-cos, sin).
    const facing = Math.atan2(-side * nx, -side * nz);
    const rx = -Math.cos(facing);
    const rz = Math.sin(facing);
    for (const along of ALONG) {
      // The knock lands to the right: it must still be on the wall.
      const handAlong = along * length + (rx * ux + rz * uz) * handSide;
      if (handAlong < 0.05 || handAlong > length - 0.05) continue;
      const x = wall.x1 + ux * length * along + side * nx * step;
      const z = wall.z1 + uz * length * along + side * nz * step;
      if (!standsClear(nav, wall, x, z)) continue;
      const spot = { x, z, facing, wallId: wall.id, key };
      if (!viewer || !hiddenFrom(walls, wall.id, x, z, viewer)) return spot;
      hidden ??= spot;
    }
  }
  return hidden;
}

/**
 * Whether the builder may stay at `spot` in the house as it is now: their
 * wall where it was, and still standing clear (a wall or a cupboard put
 * through them since: no).
 */
export function spotStillStands(building: NpcBuilding, floorIndex: number, spot: BuilderSpot): boolean {
  const wall = (building.floors[floorIndex]?.interiorWalls ?? []).find((candidate) => candidate.id === spot.wallId);
  if (!wall || wallKey(wall) !== spot.key) return false;
  const nav = storeyNav(building, floorIndex);
  return nav !== null && standsClear(nav, wall, spot.x, spot.z);
}

/** What the builder is doing `t` seconds after coming to a wall. */
export type BuilderPhase = 'knock' | 'look';

export function builderPhase(t: number, knock: WallKnock): BuilderPhase {
  return t < knock.duration ? 'knock' : 'look';
}
