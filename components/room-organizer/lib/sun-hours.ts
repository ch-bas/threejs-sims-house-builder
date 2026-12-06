/**
 * Sun hours per room (#1106): roughly how many hours of direct sun reach each
 * room of a storey on the site's chosen day. Coarse on purpose, and labelled
 * approximate: a room counts a sample when the sun is up and in front of one
 * of its windows or glazed doors in an outside wall. Nothing that would need
 * a ray cast (eaves, neighbours, trees, the sill's depth) is taken into
 * account. Pure: no React, no Three.js.
 */

import { floorKeepOut, type KeepOutBuilding } from './floor-keep-out';
import { openingOutsideSide } from './opening-walls';
import { pointInRing, floorRooms, type DetectedRoom } from './room-detect';
import { sunPosition } from './solar';
import type { FloorLayout, FurnitureItem, OpeningStyle, RoomLayout, SunSite, Vec2 } from './types';

/** Minutes between samples over the day. */
export const SUN_SAMPLE_MINUTES = 15;
/** How far inside the wall a window is probed for its room (m). */
const ROOM_PROBE = 0.3;
/** The sun must stand at least this far round from along the wall (cosine of 85°): grazing light doesn't count. */
const MIN_FACING = 0.087;
/** Doors with glass in them let the sun in like a window. */
const GLAZED_DOORS: ReadonlySet<OpeningStyle> = new Set<OpeningStyle>(['sliding', 'french', 'glazed', 'sidelights', 'bifold']);

export interface RoomSunHours {
  room: DetectedRoom;
  /** Approximate hours of direct sun, in steps of `SUN_SAMPLE_MINUTES`. */
  hours: number;
  /** Sunlit windows and glazed doors counted for the room. */
  windows: number;
}

/** Whether `item` lets the sun into its room: a window, or a door with glass. */
export function letsSunIn(item: Pick<FurnitureItem, 'type' | 'openingStyle'>): boolean {
  if (item.type === 'window') return true;
  return item.type === 'door' && item.openingStyle !== undefined && GLAZED_DOORS.has(item.openingStyle);
}

function inRoom(room: DetectedRoom, x: number, z: number): boolean {
  if (!pointInRing(room.outline, x, z)) return false;
  return !(room.holes ?? []).some((hole) => pointInRing(hole, x, z));
}

/** A window's outward normal on the plan, and the room it lights. */
interface Glazing {
  roomIndex: number;
  normal: Vec2;
}

function glazingOf(items: readonly FurnitureItem[], rooms: readonly DetectedRoom[], building: KeepOutBuilding): Glazing[] {
  const glazing: Glazing[] = [];
  for (const item of items) {
    if (!item.position || !letsSunIn(item)) continue;
    const side = openingOutsideSide(item, building);
    if (side === 0) continue;
    const r = item.rotation ?? 0;
    const normal = { x: Math.sin(r) * side, z: Math.cos(r) * side };
    const probeX = item.position.x - normal.x * ROOM_PROBE;
    const probeZ = item.position.z - normal.z * ROOM_PROBE;
    const roomIndex = rooms.findIndex((room) => inRoom(room, probeX, probeZ));
    if (roomIndex >= 0) glazing.push({ roomIndex, normal });
  }
  return glazing;
}

/**
 * Each room of storey `floorIndex` with its approximate hours of direct sun
 * on the site's day: 96 samples over the day, the sun tested against every
 * outside window's facing.
 */
export function roomSunHours(building: KeepOutBuilding, floorIndex: number, site: SunSite): RoomSunHours[] {
  const floor = building.floors[floorIndex];
  if (!floor) return [];
  const rooms = floorRooms(building, floorIndex);
  if (rooms.length === 0) return [];
  const glazing = glazingOf(floor.items, rooms, building);
  const samples = new Array<number>(rooms.length).fill(0);
  const windows = new Array<number>(rooms.length).fill(0);
  const lit = new Array<boolean>(glazing.length).fill(false);
  const steps = (24 * 60) / SUN_SAMPLE_MINUTES;
  for (let step = 0; step < steps; step++) {
    const hour = ((step + 0.5) * SUN_SAMPLE_MINUTES) / 60;
    const sun = sunPosition(site.latitude, site.day, hour, site.bearing);
    if (sun.elevation <= 0) continue;
    const [x, , z] = sun.direction;
    const flat = Math.hypot(x, z);
    const counted = new Set<number>();
    glazing.forEach((pane, index) => {
      // A sun straight overhead shines down past every window, in none.
      if (flat < 1e-6) return;
      if ((x * pane.normal.x + z * pane.normal.z) / flat <= MIN_FACING) return;
      lit[index] = true;
      counted.add(pane.roomIndex);
    });
    for (const roomIndex of counted) samples[roomIndex] = (samples[roomIndex] ?? 0) + 1;
  }
  glazing.forEach((pane, index) => {
    if (lit[index]) windows[pane.roomIndex] = (windows[pane.roomIndex] ?? 0) + 1;
  });
  return rooms.map((room, index) => ({
    room,
    hours: ((samples[index] ?? 0) * SUN_SAMPLE_MINUTES) / 60,
    windows: windows[index] ?? 0,
  }));
}

interface CacheEntry {
  key: string;
  result: RoomSunHours[];
}

/** Per storey object: a drag repaints the plan every frame and the storey stays the same object meanwhile. */
const cache = new WeakMap<FloorLayout, CacheEntry>();

/**
 * `roomSunHours`, remembered per storey object while the site and the
 * footprint stay the same: the plan repaints far more often than either
 * changes.
 */
export function cachedRoomSunHours(building: KeepOutBuilding, floorIndex: number, site: SunSite): RoomSunHours[] {
  const floor = building.floors[floorIndex];
  if (!floor) return [];
  // The storey's keep-out too: stairs moved on the floor below cut its rooms anew.
  const keepOut = floorKeepOut(building, floorIndex);
  const key = JSON.stringify([site, building.width, building.height, building.cutout ?? null, building.entrance ?? null, building.terrain ?? null, floorIndex, keepOut]);
  const hit = cache.get(floor);
  if (hit && hit.key === key) return hit.result;
  const result = roomSunHours(building, floorIndex, site);
  cache.set(floor, { key, result });
  return result;
}

/** The hours at which the scale is at its warmest. */
export const SUN_HOURS_FULL = 10;

/**
 * The overlay colour for `hours` of sun, as [r, g, b] 0..255: a cool grey
 * for none, through pale yellow, to a warm amber at `SUN_HOURS_FULL` and more.
 */
export function sunHoursColour(hours: number): readonly [number, number, number] {
  const t = Math.max(0, Math.min(1, hours / SUN_HOURS_FULL));
  const stops: ReadonlyArray<readonly [number, number, number]> = [
    [120, 144, 170],
    [255, 236, 150],
    [255, 160, 40],
  ];
  const scaled = t * (stops.length - 1);
  const index = Math.min(stops.length - 2, Math.floor(scaled));
  const f = scaled - index;
  const a = stops[index]!;
  const b = stops[index + 1]!;
  return [
    Math.round(a[0] + (b[0] - a[0]) * f),
    Math.round(a[1] + (b[1] - a[1]) * f),
    Math.round(a[2] + (b[2] - a[2]) * f),
  ];
}

/** Hours rounded to the half hour, as the overlay labels them. */
export function roundedSunHours(hours: number): number {
  return Math.round(hours * 2) / 2;
}

/**
 * What the plan draws for the sun-hours overlay (#1106): the storey's rooms
 * and the site's day, or undefined while the overlay is off or the house has
 * no site.
 */
export function planSunHours(
  layout: KeepOutBuilding & Pick<RoomLayout, 'sunSite'>,
  floorIndex: number,
  shown: boolean | undefined
): { rooms: RoomSunHours[]; day: number } | undefined {
  if (!shown || !layout.sunSite || floorIndex < 0) return undefined;
  return { rooms: cachedRoomSunHours(layout, floorIndex, layout.sunSite), day: layout.sunSite.day };
}
