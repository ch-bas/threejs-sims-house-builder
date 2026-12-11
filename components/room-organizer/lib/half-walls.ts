import { shellWalls } from './footprint';
import { isCeilingHung, isWallHung, mountBand } from './mount-band';
import { INTERIOR_WALL_THICKNESS, isOnWallAxis, projectOntoSegment } from './opening-snap';
import { interiorWallHeight } from './storeys';
import type { FloorLayout, FootprintCutout, FurnitureItem, InteriorWall, Vec2 } from './types';

/**
 * Half walls (#1178): a partition can stop at a chosen height, for a
 * breakfast bar, a kitchen divider, a balustrade or a low partition.
 * `InteriorWall.height` holds the top in metres, only for a half wall; a wall
 * without it is a full partition, as every wall was before. Pure: the
 * reducer, the 3D builder, the plan, the exports and the popover share it.
 */

/** The lowest half wall (m): lower, it is a kerb, not a wall. */
export const HALF_WALL_MIN_HEIGHT = 0.3;
/** The highest half wall (m): higher, it is a full wall with a gap over it. */
export const HALF_WALL_MAX_HEIGHT = 2;
/** What Half sets first (m): breakfast-bar height. */
export const HALF_WALL_DEFAULT_HEIGHT = 1.1;
/** The slider's step (m). */
export const HALF_WALL_STEP = 0.05;
/**
 * A wall lower than this (m) doesn't split a room: you see over it, so the
 * kitchen and the living room either side of a breakfast bar are one room.
 */
export const HALF_WALL_OPEN_BELOW = 1.5;

/** A half wall on the plan, SVG included: its band at this opacity ... */
export const HALF_WALL_PLAN_ALPHA = 0.4;
/** ... and a dashed line down its middle (px on the canvas, user units in the SVG). */
export const HALF_WALL_PLAN_DASH: readonly number[] = [4, 3];

/** Whether `value` is a height a half wall may store. */
export function isHalfWallHeight(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= HALF_WALL_MIN_HEIGHT - 1e-9 &&
    value <= HALF_WALL_MAX_HEIGHT + 1e-9
  );
}

/** A height brought into the half-wall range, to the centimetre. */
export function clampHalfWallHeight(value: number): number {
  const clamped = Math.min(HALF_WALL_MAX_HEIGHT, Math.max(HALF_WALL_MIN_HEIGHT, value));
  return Math.round(clamped * 100) / 100;
}

/**
 * Whether a wall is a half wall: one stopping below the storey's partitions
 * (`full`, `interiorWallHeight`). A stored height at or over them builds
 * full on a low storey, so it is drawn and counted as a full wall too.
 */
export function isHalfWall(wall: { height?: number | undefined }, full = Infinity): boolean {
  return wall.height !== undefined && wall.height < full - 1e-9;
}

/** `isHalfWall` on its storey: what the plan, the SVG and the DXF draw as a half wall. */
export function isHalfWallOn(wall: { height?: number | undefined }, floor: Pick<FloorLayout, 'height'>): boolean {
  return isHalfWall(wall, interiorWallHeight(floor));
}

/** How tall a wall is built: its own height, never above the storey's partitions (`full`). */
export function partitionHeight(wall: { height?: number | undefined }, full: number): number {
  return wall.height === undefined ? full : Math.min(wall.height, full);
}

/**
 * The wall at `height` (null: full), spreading `...wall` so every finish
 * survives; the same object when nothing changes. A height outside the range
 * is clamped into it.
 */
export function withWallHeight(wall: InteriorWall, height: number | null): InteriorWall {
  if (height === null || !Number.isFinite(height)) {
    if (wall.height === undefined) return wall;
    const { height: _full, ...rest } = wall;
    return rest;
  }
  const next = clampHalfWallHeight(height);
  return wall.height === next ? wall : { ...wall, height: next };
}

/**
 * Whether a wall bounds rooms and blocks the view: a full wall does, a half
 * wall only from `HALF_WALL_OPEN_BELOW` up (or from the storey's partition
 * height `full`, on a storey lower than that).
 */
export function splitsRooms(wall: { height?: number | undefined }, full = Infinity): boolean {
  return wall.height === undefined || wall.height >= Math.min(HALF_WALL_OPEN_BELOW, full) - 1e-9;
}

/** The slider's top for a storey whose partitions stand `full` high: over it, a wall is full. */
export function halfWallMaxFor(full: number): number {
  return Math.max(HALF_WALL_MIN_HEIGHT, Math.min(HALF_WALL_MAX_HEIGHT, Math.floor(full * 100) / 100));
}

/** Past its depth and the wall's half, how far a hung item may sit and still be on the wall. */
const HUNG_SLOP = 0.1;

/**
 * The interior wall a hung picture or shelf is on: the nearest within reach,
 * unless the shell (a notch wall included) is nearer. One rule for moving
 * walls (lib/wall-edit) and for the half-wall height checks.
 */
export function hungOnWall(
  item: Pick<FurnitureItem, 'depth'>,
  position: Vec2,
  walls: readonly InteriorWall[],
  roomWidth: number,
  roomDepth: number,
  cutout?: FootprintCutout | undefined
): InteriorWall | null {
  const reach = item.depth / 2 + INTERIOR_WALL_THICKNESS / 2 + HUNG_SLOP;
  let best: InteriorWall | null = null;
  let bestDistance = reach;
  for (const wall of walls) {
    const projected = projectOntoSegment(position, wall, 0);
    if (projected && projected.distance <= bestDistance) {
      best = wall;
      bestDistance = projected.distance;
    }
  }
  if (!best) return null;
  const notchWalls = shellWalls({ width: roomWidth, height: roomDepth, cutout }).filter((wall) => wall.id.startsWith('notch'));
  const toNotch = notchWalls.map((wall) => projectOntoSegment(position, wall, 0)?.distance ?? Infinity);
  const toShell = Math.min(roomWidth / 2 - Math.abs(position.x), roomDepth / 2 - Math.abs(position.z), ...toNotch);
  return toShell < bestDistance ? null : best;
}

/** A wall's yaw as an item on it takes it: its axis, either way round. */
const wallYaw = (wall: InteriorWall): number => -Math.atan2(wall.z2 - wall.z1, wall.x2 - wall.x1);

/**
 * The half wall a piece of wall decor hangs on and rises above (#1178), or
 * null: decor on a half wall must end below its top. Only decor lined up with
 * the wall counts, so a picture on a full wall beside a half wall's end is
 * not on the half wall.
 */
export function decorAboveHalfWall(
  item: FurnitureItem,
  walls: readonly InteriorWall[],
  storeyHeight: number,
  roomWidth: number,
  roomDepth: number,
  cutout?: FootprintCutout | undefined
): InteriorWall | null {
  if (!item.position || !isWallHung(item.type) || isCeilingHung(item.type)) return null;
  if (!walls.some((wall) => wall.height !== undefined)) return null;
  const wall = hungOnWall(item, item.position, walls, roomWidth, roomDepth, cutout);
  if (!wall || wall.height === undefined || !isHalfWall(wall, interiorWallHeight({ height: storeyHeight })) || !isOnWallAxis(item.rotation ?? 0, wallYaw(wall))) return null;
  return mountBand(item, storeyHeight).top > wall.height + 1e-6 ? wall : null;
}
