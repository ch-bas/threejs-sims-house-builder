/**
 * Doors and windows MUST sit on a wall — anywhere else and the cutout
 * geometry has no wall to punch through, leaving an unanchored slab
 * floating in mid-air. Force-snap their position to the nearest exterior
 * or interior wall on placement and on drag.
 */

import { CAMERA_BRACKET_ARM, WINDOW_SILL_HEIGHT } from './constants';
import { isWallFitting, LIGHT_SWITCH_TYPE, SOCKET_MOUNT_Y, SWITCH_MOUNT_Y } from './electrical-types';
import { shellWalls } from './footprint';
import type { FootprintCutout, InteriorWall, WallId } from './types';

export type WallKind = 'exterior' | 'interior';

export interface OpeningSnap {
  position: { x: number; z: number };
  /**
   * Rotation (radians, around Y) that aligns the opening's width axis with
   * the wall it's snapping to. Used as the default rotation on initial
   * placement; user-driven rotates aren't overridden by drag-snaps.
   */
  rotation: number;
  wallKind: WallKind;
  /** Distance from the original cursor position to the wall, in metres. */
  distance: number;
  /**
   * The interior wall segment this snap landed on, when `wallKind` is
   * `interior`. Wall-mounted items use it to seat on whichever side the cursor
   * is on (an interior wall has no fixed inside/outside) and to inset by the
   * wall's half-thickness so the item's back face rests on the surface rather
   * than sinking into the centreline.
   */
  interiorWall?: { x1: number; z1: number; x2: number; z2: number };
}

/**
 * How thick an interior wall is modelled (#451): the 3D partition, the
 * walker's collider, the 2D plan stroke and the SVG export all use this one
 * value.
 */
export const INTERIOR_WALL_THICKNESS = 0.16;

/**
 * A flush inset measured from the wall centreline would bury a wall-mounted
 * item's back face half the wall's depth inside it, so seating against an
 * interior wall adds this half-thickness.
 */
const INTERIOR_WALL_HALF_THICKNESS = INTERIOR_WALL_THICKNESS / 2;

/** A stretch of the north wall that isn't there: the recessed entrance's cut (#394). */
export interface WallGap {
  x0: number;
  x1: number;
}

export interface SnapOpeningOptions {
  position: { x: number; z: number };
  itemWidth: number;
  roomWidth: number;
  roomDepth: number;
  interiorWalls?: readonly InteriorWall[];
  /**
   * The span the recessed entrance cuts out of the north wall on this storey
   * (`entrancePlanOutline`): openings land on the piers either side of it,
   * never in the hole.
   */
  frontGap?: WallGap | null;
  /** The corner cut out of the building (#727): the walls it takes and the two it adds. */
  cutout?: FootprintCutout | undefined;
  /**
   * The item's current rotation: of walls just as near (a crossing), the one
   * lined up with it wins, never the one drawn first (#740).
   */
  preferRotation?: number;
  /**
   * The item's top above its floor (`wallItemTop`, #1178): a half wall lower
   * than it is no wall for it, so it seats on the next wall that holds it.
   */
  itemTop?: number | undefined;
}

/**
 * How high a door, window, camera or wall fitting reaches on its wall, from
 * the floor (#1178): what a half wall must reach to hold it. Taken from the
 * item as stored, not fitted to a low storey, so it never lets one onto a
 * wall it would rise above.
 */
export function wallItemTop(item: { type: string; height?: number | undefined; sillHeight?: number | undefined }): number | undefined {
  if (item.height === undefined) return undefined;
  if (item.type === 'window') return (item.sillHeight ?? WINDOW_SILL_HEIGHT) + item.height;
  if (isWallFitting(item.type)) return (item.type === LIGHT_SWITCH_TYPE ? SWITCH_MOUNT_Y : SOCKET_MOUNT_Y) + item.height;
  return item.height;
}

/** Whether a half wall is too low to hold an item `top` high. A full partition holds anything. */
function tooLowFor(wall: InteriorWall, top: number | undefined): boolean {
  return top !== undefined && wall.height !== undefined && wall.height < top - 1e-9;
}

/** Walls this much nearer than another are no nearer: a crossing, where a lined-up wall wins. */
const SNAP_TIE = 1e-9;

/** Each side's exterior candidate: the rotation that faces an opening or a camera into the house. */
const EXTERIOR_ROTATIONS: ReadonlyArray<readonly [WallId, number]> = [
  ['north', 0],
  ['south', Math.PI],
  ['east', -Math.PI / 2],
  ['west', Math.PI / 2],
];

export function snapOpeningToWall(options: SnapOpeningOptions): OpeningSnap {
  const { position, itemWidth, roomWidth, roomDepth } = options;
  const interiorWalls = options.interiorWalls ?? [];

  const half = itemWidth / 2;

  const candidates: OpeningSnap[] = [];
  // Ranked by the true distance to the clamped snap point, the same rule the
  // interior candidates use, so the two kinds compare fairly (#394).
  const pushExterior = (x: number, z: number, rotation: number) => {
    candidates.push({
      position: { x, z },
      rotation,
      wallKind: 'exterior',
      distance: Math.hypot(position.x - x, position.z - z),
    });
  };
  const walls = shellWalls({ width: roomWidth, height: roomDepth, cutout: options.cutout });
  for (const [side, rotation] of EXTERIOR_ROTATIONS) {
    for (const wall of walls.filter((candidate) => candidate.side === side)) {
      const notchWall = wall.id !== side;
      const gap = wall.id === 'north' ? options.frontGap : null;
      if (wall.z1 === wall.z2) {
        const runs: Array<[number, number]> = gap ? [[wall.x1, gap.x0], [gap.x1, wall.x2]] : [[wall.x1, wall.x2]];
        for (const [from, to] of runs) {
          // A pier too narrow for the opening offers no spot, nor does a notch
          // wall; a whole wall always does (clamp centres an opening wider
          // than the wall, as before).
          if ((gap || notchWall) && to - from < itemWidth) continue;
          pushExterior(clamp(position.x, from + half, to - half), wall.z1, rotation);
        }
      } else {
        if (notchWall && wall.z2 - wall.z1 < itemWidth) continue;
        pushExterior(wall.x1, clamp(position.z, wall.z1 + half, wall.z2 - half), rotation);
      }
    }
  }

  for (const wall of interiorWalls) {
    if (tooLowFor(wall, options.itemTop)) continue;
    const projected = projectOntoSegment(position, wall, half);
    if (!projected) continue;
    candidates.push({
      position: projected.point,
      // Three.js rotation.y rotates the local +X axis toward -Z, so to put
      // the opening's width axis along a wall whose direction is
      // (dx, dz), the rotation we want is -atan2(dz, dx).
      rotation: -Math.atan2(wall.z2 - wall.z1, wall.x2 - wall.x1),
      wallKind: 'interior',
      distance: projected.distance,
      interiorWall: { x1: wall.x1, z1: wall.z1, x2: wall.x2, z2: wall.z2 },
    });
  }

  const prefer = options.preferRotation;
  const lined = (candidate: OpeningSnap): number => (prefer !== undefined && isOnWallAxis(prefer, candidate.rotation) ? 0 : 1);
  candidates.sort((a, b) => (Math.abs(a.distance - b.distance) <= SNAP_TIE ? lined(a) - lined(b) : a.distance - b.distance));
  // The south, east and west walls are always candidates, so this is safe.
  return candidates[0]!;
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return (min + max) / 2;
  return Math.max(min, Math.min(max, value));
}

/** Nearest point of a segment to `point`, kept `endpointInset` clear of both ends. */
export function projectOntoSegment(
  point: { x: number; z: number },
  segment: { x1: number; z1: number; x2: number; z2: number },
  endpointInset: number
): { point: { x: number; z: number }; distance: number } | null {
  const dx = segment.x2 - segment.x1;
  const dz = segment.z2 - segment.z1;
  const lengthSquared = dx * dx + dz * dz;
  if (lengthSquared < 1e-6) return null;
  const length = Math.sqrt(lengthSquared);

  // Don't allow the opening to overflow either end of the segment.
  if (length <= endpointInset * 2) return null;
  const usableMin = endpointInset / length;
  const usableMax = 1 - endpointInset / length;

  const rawT = ((point.x - segment.x1) * dx + (point.z - segment.z1) * dz) / lengthSquared;
  const t = clamp(rawT, usableMin, usableMax);
  const projected = { x: segment.x1 + t * dx, z: segment.z1 + t * dz };
  const distance = Math.hypot(point.x - projected.x, point.z - projected.z);
  return { point: projected, distance };
}

/**
 * Which side of an interior wall the cursor is on, expressed as a sign along
 * the wall's `(sin rot, cos rot)` normal. `snapOpeningToWall` derives that
 * normal from `rot = -atan2(dz, dx)`, i.e. N = (-dz, dx)/len — the left-hand
 * perpendicular of the wall direction. A camera dropped on the −N side should
 * seat there instead of teleporting to the +N side.
 *
 * Returns +1 when the cursor lies on the +N side (or exactly on the line).
 */
function interiorWallSide(
  cursor: { x: number; z: number },
  wall: { x1: number; z1: number; x2: number; z2: number }
): 1 | -1 {
  const dx = wall.x2 - wall.x1;
  const dz = wall.z2 - wall.z1;
  // Perpendicular component of (cursor - wallStart) along N = (-dz, dx).
  const localPerp = (cursor.x - wall.x1) * -dz + (cursor.z - wall.z1) * dx;
  return localPerp >= 0 ? 1 : -1;
}

/** An opening's cut never runs a partition's full length. */
const OPENING_CUT_END_MARGIN = 0.05;

/**
 * Where an opening owned by an interior wall cuts it, as a centre offset
 * from the segment midpoint along the wall and a width — or null when the
 * opening's footprint lies entirely past an end, so there is nothing to cut.
 * The one rule the 3D wall cut (three/interior-walls.ts) and the walker's
 * door gaps (lib/walk-collision.ts) share, so a wall that looks solid is
 * solid to walk into (#399). The width is clamped to the segment, then the
 * centre to the clamped half-width so the cut never overhangs an end.
 */
export function interiorWallOpeningSpan(
  wall: { x1: number; z1: number; x2: number; z2: number },
  item: { width: number; position: { x: number; z: number } }
): { centre: number; width: number } | null {
  const length = Math.hypot(wall.x2 - wall.x1, wall.z2 - wall.z1);
  if (length < 1e-9) return null;
  const halfLen = length / 2;
  const along =
    (item.position.x - (wall.x1 + wall.x2) / 2) * ((wall.x2 - wall.x1) / length) +
    (item.position.z - (wall.z1 + wall.z2) / 2) * ((wall.z2 - wall.z1) / length);
  if (along + item.width / 2 < -halfLen || along - item.width / 2 > halfLen) return null;
  const width = Math.min(item.width, Math.max(0, length - OPENING_CUT_END_MARGIN));
  if (width <= 0) return null;
  const half = width / 2;
  return { centre: Math.max(-halfLen + half, Math.min(halfLen - half, along)), width };
}

export function isOpening(type: string): boolean {
  return type === 'door' || type === 'window';
}


/**
 * Items that belong flush against a wall. Openings (doors/windows) cut through
 * the wall; surface-mounted items (security cameras) sit against it and face
 * into the room.
 */
export function isWallMounted(type: string): boolean {
  return isOpening(type) || type === 'security-camera';
}

/**
 * Snap a surface-mounted item (e.g. a security camera) to the nearest wall,
 * then inset its centre into the room by half its depth so the body's back
 * face rests on the wall and the footprint stays in-bounds (otherwise
 * `itemInBounds` would flag a false collision). The returned rotation faces
 * the item's local +Z axis into the room, matching how the camera and its
 * vision cone are modelled.
 */
export function snapWallMountedItem(options: SnapOpeningOptions & { itemDepth: number }): OpeningSnap {
  const snap = snapOpeningToWall(options);
  // Three.js rotation.y maps the local +Z axis to (sin θ, cos θ) in world XZ.
  // For an exterior wall that direction always points into the room, so the
  // sign is +1. For an interior wall it's an arbitrary normal, so seat the item
  // on whichever side the cursor dropped and inset past the wall half-thickness
  // so the back face rests on the surface instead of the centreline.
  let inset = options.itemDepth / 2 + 0.02;
  let side: 1 | -1 = 1;
  if (snap.wallKind === 'interior' && snap.interiorWall) {
    side = interiorWallSide(options.position, snap.interiorWall);
    inset += INTERIOR_WALL_HALF_THICKNESS;
  }
  const forwardX = Math.sin(snap.rotation) * side;
  const forwardZ = Math.cos(snap.rotation) * side;
  return {
    ...snap,
    position: {
      x: snap.position.x + forwardX * inset,
      z: snap.position.z + forwardZ * inset,
    },
  };
}

/**
 * A socket or a switch (#1112) set flush on the nearest wall: its back on the
 * face, on the side of the wall the position is on, facing out from it.
 */
export function seatWallFitting(options: SnapOpeningOptions & { itemDepth: number }): { position: { x: number; z: number }; rotation: number } {
  const wall = snapOpeningToWall(options);
  // A shell wall's line is its inner face; a partition's is its centreline.
  const interior = wall.wallKind === 'interior' && wall.interiorWall;
  const side = interior ? interiorWallSide(options.position, wall.interiorWall!) : 1;
  const inset = options.itemDepth / 2 + WALL_FITTING_GAP + (interior ? INTERIOR_WALL_HALF_THICKNESS : 0);
  // Three's rotation.y faces local +Z along (sin θ, cos θ): out from the face.
  const rotation = turnOf(wall.rotation + (side < 0 ? Math.PI : 0));
  return {
    position: { x: wall.position.x + Math.sin(rotation) * inset, z: wall.position.z + Math.cos(rotation) * inset },
    rotation,
  };
}

/** A fitting's back stands this far off the wall face, so the two never z-fight. */
const WALL_FITTING_GAP = 0.003;

/** An angle in [0, 2π). */
function turnOf(angle: number): number {
  const TAU = Math.PI * 2;
  return ((angle % TAU) + TAU) % TAU;
}

/**
 * Re-seat a wall-mounted item against the nearest wall.
 *
 * - Default (flush): the item's back rests on the wall and its body sits on
 *   whichever side it currently *faces*, so a camera turned to face outside
 *   moves to the exterior side and its cone starts at the wall surface instead
 *   of passing through it.
 * - With `bracketArm`: the item stands off the wall by that distance along the
 *   wall's inward normal (a stand-off mount), independent of facing — so a
 *   bracketed camera can pan freely while its base stays on the wall.
 */
export function reseatWallMountedItem(
  options: SnapOpeningOptions & { itemDepth: number; rotation: number; bracketArm?: number }
): { x: number; z: number } {
  const snap = snapOpeningToWall(options); // wall-plane point + wall-normal rotation
  const inwardX = Math.sin(snap.rotation);
  const inwardZ = Math.cos(snap.rotation);
  const isInterior = snap.wallKind === 'interior' && snap.interiorWall != null;

  if (options.bracketArm != null) {
    // Stand-off mount: an exterior wall's normal already points into the room,
    // but an interior wall's is arbitrary, so put the arm on the cursor's side
    // instead of unconditionally along +normal (which flings it through the
    // wall when the camera sits on the −normal side).
    const bracketSide = isInterior ? interiorWallSide(options.position, snap.interiorWall!) : 1;
    return {
      x: snap.position.x + inwardX * bracketSide * options.bracketArm,
      z: snap.position.z + inwardZ * bracketSide * options.bracketArm,
    };
  }

  const facingX = Math.sin(options.rotation);
  const facingZ = Math.cos(options.rotation);
  // +1 if the item faces along the wall normal, −1 if it faces the other side.
  const side = facingX * inwardX + facingZ * inwardZ >= 0 ? 1 : -1;
  // Interior walls are thick; inset past the half-thickness so the back face
  // rests on the surface rather than embedding into the centreline.
  const inset = options.itemDepth / 2 + 0.02 + (isInterior ? INTERIOR_WALL_HALF_THICKNESS : 0);
  return {
    x: snap.position.x + inwardX * side * inset,
    z: snap.position.z + inwardZ * side * inset,
  };
}

export interface SettledPlacement {
  position: { x: number; z: number };
  /** Present only when the item's rotation must change to stay wall-aligned. */
  rotation?: number;
  /** Present for surface-mounted items (cameras): the wall's inward-normal yaw. */
  wallRotation?: number;
}

/**
 * Settle a wall-mounted item's committed position back onto its wall — the
 * single re-snap rule shared by drag release, group-drag commits, keyboard
 * nudges, and duplication, so no code path can strand an opening off its
 * wall (#116). Returns null for items that don't mount on walls.
 */
export function settleWallMountedItem(
  item: {
    type: string;
    width: number;
    depth: number;
    rotation?: number;
    cameraBracket?: boolean;
    height?: number;
    sillHeight?: number;
  },
  position: { x: number; z: number },
  roomWidth: number,
  roomDepth: number,
  interiorWalls: readonly InteriorWall[] = [],
  frontGap?: WallGap | null,
  cutout?: FootprintCutout
): SettledPlacement | null {
  // At a crossing, the wall it is lined up with keeps it (a bracketed camera pans freely: no say).
  const prefer = {
    ...(item.rotation !== undefined && !item.cameraBracket ? { preferRotation: item.rotation } : {}),
    // A half wall lower than the item holds none of it (#1178).
    itemTop: wallItemTop(item),
  };
  if (isOpening(item.type)) {
    const snapped = snapOpeningToWall({
      position,
      itemWidth: item.width,
      roomWidth,
      roomDepth,
      interiorWalls,
      cutout,
      ...(frontGap ? { frontGap } : {}),
      ...prefer,
    });
    const patch: SettledPlacement = { position: snapped.position };
    // A 180° flip is still wall-aligned (it picks the hinge/facing side) —
    // only re-derive the rotation when the opening actually left its wall
    // axis, e.g. dragged onto a perpendicular wall (#144).
    if (!isOnWallAxis(item.rotation ?? 0, snapped.rotation)) patch.rotation = snapped.rotation;
    return patch;
  }
  // The electrical layer's wall fittings (#1112) sit flush, facing the side they were put on.
  if (isWallFitting(item.type)) {
    const seated = seatWallFitting({
      position,
      itemWidth: item.width,
      itemDepth: item.depth,
      roomWidth,
      roomDepth,
      interiorWalls,
      cutout,
      ...(frontGap ? { frontGap } : {}),
      ...prefer,
    });
    const patch: SettledPlacement = { position: seated.position };
    const turn = turnOf((item.rotation ?? 0) - seated.rotation);
    if (turn > 1e-3 && turn < Math.PI * 2 - 1e-3) patch.rotation = seated.rotation;
    return patch;
  }
  if (item.type === 'security-camera') {
    const snapped = snapWallMountedItem({
      position,
      itemWidth: item.width,
      itemDepth: item.depth,
      roomWidth,
      roomDepth,
      interiorWalls,
      cutout,
      ...(frontGap ? { frontGap } : {}),
      ...prefer,
    });
    if (item.cameraBracket) {
      const reseated = reseatWallMountedItem({
        position,
        itemWidth: item.width,
        itemDepth: item.depth,
        roomWidth,
        roomDepth,
        interiorWalls,
        cutout,
        ...(frontGap ? { frontGap } : {}),
        ...prefer,
      ...prefer,
        rotation: item.rotation ?? snapped.rotation,
        bracketArm: CAMERA_BRACKET_ARM,
      });
      return { position: reseated, wallRotation: snapped.rotation };
    }
    // Flush cameras are locked to the wall's normal axis but may face either
    // way — outward (wallRotation + π) is a supported state that seats the
    // body on the EXTERIOR side (see FurnitureItem.wallRotation and the
    // rotate handler). Keep an axis-aligned rotation and reseat on the side
    // the camera faces; only an off-axis rotation (a cross-wall move) is
    // re-derived. Blindly resetting to the inward normal here undid the
    // user's outward flip on every nudge, drag release, and duplicate (#144).
    const current = item.rotation ?? snapped.rotation;
    const rotation = isOnWallAxis(current, snapped.rotation) ? current : snapped.rotation;
    const reseated = reseatWallMountedItem({
      position,
      itemWidth: item.width,
      itemDepth: item.depth,
      roomWidth,
      roomDepth,
      interiorWalls,
      cutout,
      ...(frontGap ? { frontGap } : {}),
      ...prefer,
      rotation,
    });
    const patch: SettledPlacement = { position: reseated, wallRotation: snapped.rotation };
    if (Math.abs((item.rotation ?? 0) - rotation) > 1e-3) patch.rotation = rotation;
    return patch;
  }
  return null;
}

/** Half a degree: what a typed whole-degree angle may miss an opening's axis by. */
const TYPED_TURN_SLACK = Math.PI / 360;

/**
 * The rotation a typed angle gives a door or window on its wall (#740): its
 * own, or turned round, whichever the angle is within half a degree of; null
 * for an angle off its wall's axis.
 */
export function openingTurn(current: number, typed: number): number | null {
  const TAU = Math.PI * 2;
  const off = (((typed - current) % TAU) + TAU) % TAU;
  if (off <= TYPED_TURN_SLACK || off >= TAU - TYPED_TURN_SLACK) return current;
  if (Math.abs(off - Math.PI) <= TYPED_TURN_SLACK) return (((current + Math.PI) % TAU) + TAU) % TAU;
  return null;
}

/** True when `rotation` lies on the wall's normal axis (≡ wallRotation mod π). */
export function isOnWallAxis(rotation: number, wallRotation: number): boolean {
  const TAU = Math.PI * 2;
  const diff = (((rotation - wallRotation) % TAU) + TAU) % TAU;
  return diff < 1e-3 || Math.abs(diff - Math.PI) < 1e-3 || diff > TAU - 1e-3;
}
