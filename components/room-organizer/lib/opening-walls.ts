import { isInsideBuilding, shellWalls, type FootprintBuilding } from './footprint';
import { INTERIOR_WALL_THICKNESS } from './opening-snap';
import { DOOR_FRAME, doorStyle, windowStyle } from './opening-style';
import type { FloorLayout, FurnitureItem, InteriorWall, RoomLayout } from './types';

/**
 * Which wall a door or window stands in, and what that means for the parts
 * that hang on a wall face rather than in the opening (#1034): a barn door's
 * leaf and rail, a window's shutters, a pocket door's cavity. Pure maths,
 * shared by the plan, the exports, the clearance check, the 3D builders and
 * the placement refusals.
 */

/** A barn door's leaf: how far it stands off the face it hangs on, and how thick it is (#1034). */
export const BARN_STANDOFF = 0.012;
export const BARN_LEAF = 0.04;
/** A barn door's casings on an outer wall, which has no thickness: a thin trim, this deep. */
export const BARN_SHELL_TRIM = 0.03;
/** A barn door's rail stands this far over the opening's head, and the leaf hangs just under it. */
export const BARN_RAIL_RISE = 0.09;

/**
 * The face a barn door's leaf hangs off, from the wall's centre line: a
 * partition's face (or the frame's, if deeper), or on an outer wall its
 * thin trim, so the leaf runs close along the wall plane.
 */
export function barnLeafFace(outerWall: boolean, depth: number): number {
  return outerWall ? BARN_SHELL_TRIM / 2 : Math.max(depth, INTERIOR_WALL_THICKNESS) / 2;
}

/** The top of a barn door's leaf over the floor, under its rail. */
export function barnLeafTop(height: number): number {
  return height + BARN_RAIL_RISE - 0.03;
}

/** Between a window's frame and a shutter folded back beside it, metres: clear of the outside sill's overhang. */
export const SHUTTER_GAP = 0.05;

/** How far either side of its wall line a door or window is probed for indoors and out. */
const SIDE_PROBE = 0.3;

/**
 * The side of its wall that is outdoors, in the opening's local Z: +1 its
 * local +Z, −1 its −Z, 0 when both sides are indoors (a partition) or both
 * out. Read from the footprint, so it holds whichever way the opening was
 * turned, and on an L's notch walls.
 */
export function openingOutsideSide(item: Pick<FurnitureItem, 'position' | 'rotation'>, building: FootprintBuilding): -1 | 0 | 1 {
  if (!item.position) return 0;
  const r = item.rotation ?? 0;
  const ix = Math.sin(r) * SIDE_PROBE;
  const iz = Math.cos(r) * SIDE_PROBE;
  const plus = isInsideBuilding(building, item.position.x + ix, item.position.z + iz);
  const minus = isInsideBuilding(building, item.position.x - ix, item.position.z - iz);
  if (plus === minus) return 0;
  return plus ? -1 : 1;
}

/** Whether an opening has parts hung on a wall face, placed by the wall it stands in: a barn door, a shuttered window. */
export function hangsOnWallFace(item: Pick<FurnitureItem, 'type' | 'openingStyle'>): boolean {
  return (item.type === 'door' && doorStyle(item) === 'barn') || (item.type === 'window' && windowStyle(item) === 'shuttered');
}

/** Whether a door runs along its wall when it opens, so the wall must have room for it: a barn door's rail, a pocket door's pocket. */
export function hasDoorTrack(item: Pick<FurnitureItem, 'type' | 'openingStyle'>): boolean {
  if (item.type !== 'door') return false;
  const style = doorStyle(item);
  return style === 'barn' || style === 'pocket';
}

/**
 * The stretch of the wall a door's track takes, in the door's local X
 * (before mirroring): a barn door's rail from the far jamb past the opening
 * to where the leaf parks (+X), a pocket door's pocket beside it (−X).
 */
export function doorTrackSpan(item: Pick<FurnitureItem, 'type' | 'openingStyle' | 'width'>): [number, number] | null {
  if (!hasDoorTrack(item)) return null;
  const half = item.width / 2;
  if (doorStyle(item) === 'barn') return [-half, half + item.width];
  const inner = Math.max(0, item.width - 2 * DOOR_FRAME);
  return [-half - inner, half];
}

interface WallSegment {
  id: string;
  shell: boolean;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
}

/** Shell walls claim an opening this close; partitions only nearer (as `three/wall-openings.ts` classifies). */
const SHELL_NEARNESS = 0.6;
const PARTITION_NEARNESS = 0.4;

function segmentDistance(x: number, z: number, s: WallSegment): number {
  const vx = s.x2 - s.x1;
  const vz = s.z2 - s.z1;
  const lengthSquared = vx * vx + vz * vz;
  if (lengthSquared < 1e-12) return Math.hypot(x - s.x1, z - s.z1);
  const t = Math.max(0, Math.min(1, ((x - s.x1) * vx + (z - s.z1) * vz) / lengthSquared));
  return Math.hypot(x - (s.x1 + t * vx), z - (s.z1 + t * vz));
}

function wallsOf(building: FootprintBuilding, interiorWalls: readonly InteriorWall[]): WallSegment[] {
  return [
    ...shellWalls(building).map((w) => ({ id: `shell:${w.id}`, shell: true, x1: w.x1, z1: w.z1, x2: w.x2, z2: w.z2 })),
    ...interiorWalls.map((w) => ({ id: w.id, shell: false, x1: w.x1, z1: w.z1, x2: w.x2, z2: w.z2 })),
  ];
}

/** The wall an opening stands in: the nearest in reach, as the wall cuts decide it. */
function ownerOf(item: FurnitureItem, walls: readonly WallSegment[]): WallSegment | null {
  if (!item.position) return null;
  let best: WallSegment | null = null;
  let bestDistance = Infinity;
  for (const wall of walls) {
    const distance = segmentDistance(item.position.x, item.position.z, wall);
    if (distance > (wall.shell ? SHELL_NEARNESS : PARTITION_NEARNESS) || distance >= bestDistance) continue;
    best = wall;
    bestDistance = distance;
  }
  return best;
}

/** Slack at a wall end and between neighbours, metres: touching is fine. */
const TRACK_SLACK = 0.01;
/** How close another wall's end must come to count as meeting this one: its half-thickness and a little. */
const JUNCTION_REACH = INTERIOR_WALL_THICKNESS / 2 + 0.02;

/**
 * Why a barn or pocket door can't stand where `item` puts it (#1034), or
 * null when it can (and for every other item). A pocket door slides into a
 * partition, so an outer wall has none to give; a barn door's rail and a
 * pocket door's pocket must stay on the wall it is in, clear of its ends,
 * of every other door and window in it, and of a wall that meets it on the
 * side the track runs (either side for a pocket, which is in the wall).
 */
export function doorTrackRefusal(
  item: FurnitureItem,
  items: readonly FurnitureItem[],
  building: FootprintBuilding,
  interiorWalls: readonly InteriorWall[] = []
): string | null {
  const span = doorTrackSpan(item);
  if (!span || !item.position) return null;
  const pocket = doorStyle(item) === 'pocket';
  const walls = wallsOf(building, interiorWalls);
  const owner = ownerOf(item, walls);
  if (!owner) return null;
  if (pocket && owner.shell) return 'A pocket door slides into a partition: put it in an inside wall.';
  const what = pocket ? 'pocket door’s pocket' : 'barn door’s rail';
  const length = Math.hypot(owner.x2 - owner.x1, owner.z2 - owner.z1);
  if (length < 1e-9) return null;
  const ux = (owner.x2 - owner.x1) / length;
  const uz = (owner.z2 - owner.z1) / length;
  const alongOf = (x: number, z: number) => (x - owner.x1) * ux + (z - owner.z1) * uz;
  // The door's local +X in plan is (cos r, −sin r); a mirrored door's track runs the other way.
  const r = item.rotation ?? 0;
  const runs = (Math.cos(r) * ux - Math.sin(r) * uz >= 0 ? 1 : -1) * (item.mirrored ? -1 : 1);
  const centre = alongOf(item.position.x, item.position.z);
  const a = centre + runs * span[0];
  const b = centre + runs * span[1];
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  if (lo < -TRACK_SLACK || hi > length + TRACK_SLACK) return `The ${what} would run past the end of the wall.`;

  // Another door or window in the same wall, across the track.
  for (const other of items) {
    if (other.id === item.id || !other.position || (other.type !== 'door' && other.type !== 'window')) continue;
    if (ownerOf(other, walls)?.id !== owner.id) continue;
    const at = alongOf(other.position.x, other.position.z);
    if (at + other.width / 2 > lo + TRACK_SLACK && at - other.width / 2 < hi - TRACK_SLACK) {
      return `The ${what} would run across the ${other.name}.`;
    }
  }

  // A wall meeting this one along the track: on the leaf's side for a barn
  // door (its local +Z), on either side for a pocket in the wall.
  const nx = -uz;
  const nz = ux;
  const leafSide = Math.sin(r) * nx + Math.cos(r) * nz >= 0 ? 1 : -1;
  for (const wall of walls) {
    if (wall.id === owner.id) continue;
    for (const [x, z, fx, fz] of [
      [wall.x1, wall.z1, wall.x2, wall.z2],
      [wall.x2, wall.z2, wall.x1, wall.z1],
    ] as const) {
      const across = (x - owner.x1) * nx + (z - owner.z1) * nz;
      if (Math.abs(across) > JUNCTION_REACH) continue;
      const at = alongOf(x, z);
      if (at <= lo + TRACK_SLACK || at >= hi - TRACK_SLACK) continue;
      // Which side of this wall the other one runs off to.
      const away = (fx - owner.x1) * nx + (fz - owner.z1) * nz;
      if (pocket || Math.sign(away) === leafSide) return `The ${what} would run into a wall.`;
    }
    // A wall running right across this one, inside the track.
    const dx = wall.x2 - wall.x1;
    const dz = wall.z2 - wall.z1;
    const s1 = (wall.x1 - owner.x1) * nx + (wall.z1 - owner.z1) * nz;
    const s2 = (wall.x2 - owner.x1) * nx + (wall.z2 - owner.z1) * nz;
    if (s1 * s2 < 0 && Math.abs(s1) > JUNCTION_REACH && Math.abs(s2) > JUNCTION_REACH) {
      const t = s1 / (s1 - s2);
      const at = alongOf(wall.x1 + dx * t, wall.z1 + dz * t);
      if (at > lo + TRACK_SLACK && at < hi - TRACK_SLACK) return `The ${what} would run into a wall.`;
    }
  }
  return null;
}

/**
 * `doorTrackRefusal` for an item as it would be after an edit, on the storey
 * that has it (or `floor`, for an item not placed yet).
 */
export function doorTrackRefusalIn(next: FurnitureItem, layout: Pick<RoomLayout, 'width' | 'height' | 'cutout' | 'floors'>, floor?: FloorLayout): string | null {
  if (!hasDoorTrack(next)) return null;
  const storey = floor ?? layout.floors.find((candidate) => candidate.items.some((entry) => entry.id === next.id));
  if (!storey) return null;
  return doorTrackRefusal(next, storey.items, layout, storey.interiorWalls ?? []);
}
