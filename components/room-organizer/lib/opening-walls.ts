import { isInsideBuilding, shellWalls, type FootprintBuilding } from './footprint';
import { t } from './i18n';
import { itemLabel } from './i18n/names';
import { INTERIOR_WALL_THICKNESS } from './opening-snap';
import { DOOR_FRAME, doorStyle, windowStyle } from './opening-style';
import { entrancePlanOutline, type EntranceBuilding } from './street';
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
/** How near the front wall's line the recessed entrance's gap must lie to count as cut out of it. */
const PORCH_REACH = 0.05;

/**
 * Where openings stand, for the checks that need more than the footprint:
 * the storey's recessed entrance, whose gap in the front wall (`x0`..`x1`
 * along it, `entrancePlanOutline`) no rail, pocket or shutter may cross.
 */
export interface OpeningWallContext extends FootprintBuilding {
  porch?: { x0: number; x1: number } | null | undefined;
}

/** The context of storey `floorIndex`: the footprint and that storey's porch gap. */
export function openingWallContext(layout: EntranceBuilding & FootprintBuilding, floorIndex: number): OpeningWallContext {
  const porch = entrancePlanOutline(layout, floorIndex);
  return { width: layout.width, height: layout.height, ...(layout.cutout ? { cutout: layout.cutout } : {}), ...(porch ? { porch: { x0: porch.x0, x1: porch.x1 } } : {}) };
}

/** A wall line in the frame of `owner`: positions along it, and the porch gap's stretch of it if it is cut there. */
interface WallFrame {
  owner: WallSegment;
  length: number;
  along(x: number, z: number): number;
  across(x: number, z: number): number;
  porch: [number, number] | null;
}

function frameOf(owner: WallSegment, context: OpeningWallContext): WallFrame | null {
  const length = Math.hypot(owner.x2 - owner.x1, owner.z2 - owner.z1);
  if (length < 1e-9) return null;
  const ux = (owner.x2 - owner.x1) / length;
  const uz = (owner.z2 - owner.z1) / length;
  const along = (x: number, z: number) => (x - owner.x1) * ux + (z - owner.z1) * uz;
  const across = (x: number, z: number) => (x - owner.x1) * -uz + (z - owner.z1) * ux;
  let porch: [number, number] | null = null;
  const gap = context.porch;
  if (owner.shell && gap) {
    // The recess cuts the front (north) wall's line, z = −depth/2.
    const z = -context.height / 2;
    if (Math.abs(across(gap.x0, z)) <= PORCH_REACH && Math.abs(across(gap.x1, z)) <= PORCH_REACH) {
      const a = along(gap.x0, z);
      const b = along(gap.x1, z);
      porch = [Math.min(a, b), Math.max(a, b)];
    }
  }
  return { owner, length, along, across, porch };
}

/** The stretch of its wall a door's track takes, low to high along the wall, with the wall's frame. */
function trackOnWall(item: FurnitureItem, walls: readonly WallSegment[], context: OpeningWallContext): { frame: WallFrame; lo: number; hi: number } | null {
  const span = doorTrackSpan(item);
  if (!span || !item.position) return null;
  const owner = ownerOf(item, walls);
  const frame = owner ? frameOf(owner, context) : null;
  if (!frame) return null;
  // The door's local +X in plan is (cos r, −sin r); a mirrored door's track runs the other way.
  const r = item.rotation ?? 0;
  const u = frame.along(frame.owner.x1 + Math.cos(r), frame.owner.z1 - Math.sin(r));
  const runs = (u >= 0 ? 1 : -1) * (item.mirrored ? -1 : 1);
  const centre = frame.along(item.position.x, item.position.z);
  const a = centre + runs * span[0];
  const b = centre + runs * span[1];
  return { frame, lo: Math.min(a, b), hi: Math.max(a, b) };
}

const overlaps = (lo: number, hi: number, from: number, to: number): boolean => to > lo + TRACK_SLACK && from < hi - TRACK_SLACK;

/** The name of a door's track for a reason: its rail or its pocket. */
/** Whether a door's track is a pocket door's pocket (else a barn door's rail). */
function isPocket(door: FurnitureItem): boolean {
  return doorStyle(door) === 'pocket';
}

/**
 * Why a door or window can't stand where `item` puts it (#1034), or null
 * when it can (and for every other item). A pocket door slides into a
 * partition, so an outer wall has none to give; a barn door's rail and a
 * pocket door's pocket must stay on the wall it is in, clear of its ends,
 * of the porch's gap in the front wall, of every other door and window in
 * it, and of a wall that meets it on the side the track runs (either side
 * for a pocket, which is in the wall). And no door or window may stand in
 * another barn or pocket door's track.
 */
export function doorTrackRefusal(
  item: FurnitureItem,
  items: readonly FurnitureItem[],
  context: OpeningWallContext,
  interiorWalls: readonly InteriorWall[] = []
): string | null {
  if (!item.position || (item.type !== 'door' && item.type !== 'window')) return null;
  const walls = wallsOf(context, interiorWalls);
  return ownTrackRefusal(item, items, walls, context) ?? othersTrackRefusal(item, items, walls, context);
}

function ownTrackRefusal(item: FurnitureItem, items: readonly FurnitureItem[], walls: readonly WallSegment[], context: OpeningWallContext): string | null {
  if (!hasDoorTrack(item)) return null;
  const pocket = doorStyle(item) === 'pocket';
  const owner = ownerOf(item, walls);
  if (!owner) return null;
  if (pocket && owner.shell) return t('refusals.pocketInOuterWall');
  const track = trackOnWall(item, walls, context);
  if (!track) return null;
  const { frame, lo, hi } = track;
  if (lo < -TRACK_SLACK || hi > frame.length + TRACK_SLACK) return t(pocket ? 'refusals.pocketPastEnd' : 'refusals.railPastEnd');
  if (frame.porch && overlaps(lo, hi, frame.porch[0], frame.porch[1])) return t(pocket ? 'refusals.pocketAcrossPorch' : 'refusals.railAcrossPorch');

  // Another door or window in the same wall, across the track.
  for (const other of items) {
    if (other.id === item.id || !other.position || (other.type !== 'door' && other.type !== 'window')) continue;
    if (ownerOf(other, walls)?.id !== owner.id) continue;
    const at = frame.along(other.position.x, other.position.z);
    if (overlaps(lo, hi, at - other.width / 2, at + other.width / 2)) return t(pocket ? 'refusals.pocketAcrossItem' : 'refusals.railAcrossItem', { item: itemLabel(other) });
  }

  // A wall meeting this one along the track: on the leaf's side for a barn
  // door (its local +Z), on either side for a pocket in the wall.
  const r = item.rotation ?? 0;
  const leafSide = frame.across(owner.x1 + Math.sin(r), owner.z1 + Math.cos(r)) >= 0 ? 1 : -1;
  for (const wall of walls) {
    if (wall.id === owner.id) continue;
    for (const [x, z, fx, fz] of [
      [wall.x1, wall.z1, wall.x2, wall.z2],
      [wall.x2, wall.z2, wall.x1, wall.z1],
    ] as const) {
      if (Math.abs(frame.across(x, z)) > JUNCTION_REACH) continue;
      const at = frame.along(x, z);
      if (at <= lo + TRACK_SLACK || at >= hi - TRACK_SLACK) continue;
      // Which side of this wall the other one runs off to.
      if (pocket || Math.sign(frame.across(fx, fz)) === leafSide) return t(pocket ? 'refusals.pocketIntoWall' : 'refusals.railIntoWall');
    }
    // A wall running right across this one, inside the track.
    const s1 = frame.across(wall.x1, wall.z1);
    const s2 = frame.across(wall.x2, wall.z2);
    if (s1 * s2 < 0 && Math.abs(s1) > JUNCTION_REACH && Math.abs(s2) > JUNCTION_REACH) {
      const cross = s1 / (s1 - s2);
      const at = frame.along(wall.x1 + (wall.x2 - wall.x1) * cross, wall.z1 + (wall.z2 - wall.z1) * cross);
      if (at > lo + TRACK_SLACK && at < hi - TRACK_SLACK) return t(pocket ? 'refusals.pocketIntoWall' : 'refusals.railIntoWall');
    }
  }
  return null;
}

/** A door or window standing in another barn or pocket door's track, on the same wall. */
function othersTrackRefusal(item: FurnitureItem, items: readonly FurnitureItem[], walls: readonly WallSegment[], context: OpeningWallContext): string | null {
  const owner = ownerOf(item, walls);
  if (!owner || !item.position) return null;
  for (const door of items) {
    if (door.id === item.id || !hasDoorTrack(door)) continue;
    const track = trackOnWall(door, walls, context);
    if (!track || track.frame.owner.id !== owner.id) continue;
    const at = track.frame.along(item.position.x, item.position.z);
    if (overlaps(track.lo, track.hi, at - item.width / 2, at + item.width / 2)) return t(isPocket(door) ? 'refusals.itemInPocket' : 'refusals.itemInRail', { item: itemLabel(item) });
  }
  return null;
}

/**
 * `doorTrackRefusal` for an item as it would be after an edit, on the storey
 * that has it (or `floor`, for an item not placed yet): with that storey's
 * porch gap.
 */
export function doorTrackRefusalIn(next: FurnitureItem, layout: Pick<RoomLayout, 'width' | 'height' | 'cutout' | 'floors' | 'entrance' | 'terrain'>, floor?: FloorLayout): string | null {
  if (next.type !== 'door' && next.type !== 'window') return null;
  const index = floor ? layout.floors.indexOf(floor) : layout.floors.findIndex((candidate) => candidate.items.some((entry) => entry.id === next.id));
  const storey = floor ?? layout.floors[index];
  if (!storey) return null;
  return doorTrackRefusal(next, storey.items, openingWallContext(layout, index), storey.interiorWalls ?? []);
}

/**
 * Which of a shuttered window's two shutters can fold back (#1034), its
 * local −X and +X: one that would lie across the porch's gap in the front
 * wall is left off. Both elsewhere.
 */
export function shutterSides(item: FurnitureItem, context: OpeningWallContext): [boolean, boolean] {
  if (!item.position || !context.porch) return [true, true];
  const owner = ownerOf(item, wallsOf(context, []));
  const frame = owner ? frameOf(owner, context) : null;
  if (!frame?.porch) return [true, true];
  const r = item.rotation ?? 0;
  const runs = frame.along(frame.owner.x1 + Math.cos(r), frame.owner.z1 - Math.sin(r)) >= 0 ? 1 : -1;
  const centre = frame.along(item.position.x, item.position.z);
  const half = item.width / 2;
  const clear = (sign: -1 | 1): boolean => {
    const a = centre + runs * sign * (half + SHUTTER_GAP);
    const b = centre + runs * sign * (half + SHUTTER_GAP + half);
    return !overlaps(Math.min(a, b), Math.max(a, b), frame.porch![0], frame.porch![1]);
  };
  return [clear(-1), clear(1)];
}

/**
 * `shutterSides` for the builders and the build key, in the mesh's built
 * frame: a mirrored window's group is flipped (scale.x −1), so what it built
 * at local −X stands at +X and the pair swaps. Undefined unless a shuttered
 * window leaves a shutter off.
 */
export function droppedShutters(item: FurnitureItem, context: OpeningWallContext): readonly [boolean, boolean] | undefined {
  if (item.type !== 'window' || windowStyle(item) !== 'shuttered') return undefined;
  const [minus, plus] = shutterSides(item, context);
  if (minus && plus) return undefined;
  return item.mirrored ? [plus, minus] : [minus, plus];
}
