/**
 * The house as the move-in day and the critic see it (#1023, #1024): every
 * storey's walker nav (lib/npc-path), seats and need spots (lib/npc-seats,
 * lib/npc-needs, lib/npc-garden), its rooms (lib/room-detect, typed by
 * lib/room-score), and the stairs that join the storeys. The live walkers
 * keep to their storey; a resident takes the stairs, so a walk from one
 * storey to another runs to the foot of a flight, up it and on from the
 * top. Pure and headless (no Three.js, no clock, no randomness): built
 * once per hand-over, never per frame.
 */

import { floorKeepOut } from '../floor-keep-out';
import { isInsideBuilding } from '../footprint';
import { type NpcBuilding, findGardenSeats, findGardenSpots, gardenNavInput } from '../npc-garden';
import { type NeedSpot, findNeedSpots } from '../npc-needs';
import { type NpcNav, buildNpcNav, cellAt, cellX, cellZ, findNpcPath, isFreeAt, nearestFreeCell } from '../npc-path';
import { type NpcSeat, findNpcSeats } from '../npc-seats';
import { openingAxes, type PlacedItem } from '../plan-export/plan-geometry';
import { floorRooms, ringArea } from '../room-detect';
import { classifyRoom, onZoneEdge, WINDOW_EDGE_REACH, type RoomType } from '../room-score';
import { stairTopNosing } from '../stairs';
import { stairRise } from '../storeys';
import { itemsInZone, regionShape, zoneContains, type ZoneShape } from '../zones';
import type { FloorLayout, FurnitureItem, InteriorWall, RoomLayout } from '../types';

/** A point on a storey. */
export interface Place {
  readonly floor: number;
  readonly x: number;
  readonly z: number;
}

/** A room of a storey: a region the walls close, typed by what stands in it. */
export interface HouseRoom {
  /** `<floor>:<index>`: stable for one build. */
  readonly key: string;
  readonly floor: number;
  readonly shape: ZoneShape;
  readonly type: RoomType | null;
  readonly area: number;
  /** Placed items whose centre is inside, doors and windows left out. */
  readonly items: readonly FurnitureItem[];
  /** Windows on the room's edge. */
  readonly windows: number;
  /** The doors in its edge, by id. */
  readonly doors: readonly string[];
  /** Its bounding box's short and long side (m). */
  readonly short: number;
  readonly long: number;
}

/** A door and the rooms either side of it; null for the outside. */
export interface HouseDoor {
  readonly item: FurnitureItem;
  readonly floor: number;
  readonly sides: readonly [HouseRoom | null, HouseRoom | null];
}

/** A flight from one storey to the next. */
export interface StairLink {
  readonly itemId: string;
  readonly lower: Place;
  readonly upper: Place;
  /** The walk up the flight (m). */
  readonly length: number;
}

export interface HouseStorey {
  readonly index: number;
  readonly floor: FloorLayout;
  readonly nav: NpcNav | null;
  readonly seats: readonly NpcSeat[];
  /** Every need spot, garden ones included on the ground storey. */
  readonly spots: readonly NeedSpot[];
  readonly rooms: readonly HouseRoom[];
  readonly doors: readonly HouseDoor[];
}

export interface HouseWorld {
  readonly layout: RoomLayout;
  readonly storeys: readonly HouseStorey[];
  readonly stairs: readonly StairLink[];
  /**
   * The walk between two places (m), up and down the stairs as needed;
   * Infinity when there is no way. Each storey's legs are cached.
   */
  distance(from: Place, to: Place): number;
  /** Whether a walker at `from` can get to `to` at all (no pathing: regions only). */
  reaches(from: Place, to: Place): boolean;
  /** The room a place is in, or null (outside, or a floor with no rooms). */
  roomAt(place: Place): HouseRoom | null;
  /** Whether a place is on the lot rather than indoors. */
  outside(place: Place): boolean;
}

/** How far past a flight's foot and head a walker steps on or off (m). */
const STAIR_STEP_OFF = 0.35;
/** How far either side of a door's wall line its two rooms are looked for (m). */
const DOOR_SIDE = 0.45;
/** Footprints past this (m) are no lot the game offers. */
const MAX_FOOTPRINT = 1000;
/** Indoor cells past which a storey's walks are estimated, not pathed (a 28 m square storey). */
const EXACT_CELLS = 20000;
/** How much longer than the straight line an estimated walk is. */
const DETOUR = 1.25;
/** A point counts as stood on from free floor this near it (m). */
const SNAP_REACH = 0.45;
/** Path buffer: room for 256 waypoints, past any route a house holds. */
const PATH_POINTS = 256;

/** A place for each end of a flight, in world metres. */
function stairEnds(item: FurnitureItem, floorBelow: FloorLayout | undefined): { lower: { x: number; z: number }; upper: { x: number; z: number }; length: number } {
  const rotation = item.rotation ?? 0;
  const at = item.position!;
  const world = (lx: number, lz: number) => ({
    x: at.x + lx * Math.cos(rotation) + lz * Math.sin(rotation),
    z: at.z - lx * Math.sin(rotation) + lz * Math.cos(rotation),
  });
  const rise = stairRise(item, floorBelow);
  const winder = item.stairsShape === 'winder';
  const hw = item.width / 2;
  const hd = item.depth / 2;
  // The first tread is at local −z; a winder starts on its −x half.
  const lower = world(winder ? -hw / 2 : 0, -hd - STAIR_STEP_OFF);
  // The head: the top nosing's edge, stepped past (#572).
  const nosing = stairTopNosing(item, rise);
  const zs = nosing.map(([, z]) => z);
  const head = winder ? Math.min(...zs) : Math.max(...zs);
  const onHead = nosing.filter(([, z]) => Math.abs(z - head) < 1e-6);
  const headX = onHead.reduce((sum, [x]) => sum + x, 0) / Math.max(1, onHead.length);
  const upper = world(headX, head + (winder ? -STAIR_STEP_OFF : STAIR_STEP_OFF));
  // Along the treads and up the rise.
  const going = winder ? item.depth * 2 : item.depth;
  return { lower, upper, length: Math.hypot(going, rise) };
}

/** The key items and walls are put in order by: what and where, so a house's order in storage never changes its day (#1023). */
function itemKey(item: FurnitureItem): string {
  const n = (v: number | undefined) => (v ?? 0).toFixed(4).padStart(14, ' ');
  return [item.type, n(item.position?.x), n(item.position?.z), n(item.rotation), n(item.width), n(item.depth), n(item.height), item.id].join('|');
}

function wallKey(wall: InteriorWall): string {
  const n = (v: number) => v.toFixed(4).padStart(14, ' ');
  // Either end first: a wall drawn the other way is the same wall.
  const [a, b] = [`${n(wall.x1)}${n(wall.z1)}`, `${n(wall.x2)}${n(wall.z2)}`].sort();
  return `${a}${b}${wall.id}`;
}

const finite = (v: number | undefined) => v === undefined || Number.isFinite(v);

/** A storey in canonical order, anything with a size or place that isn't a number left out. */
function canonicalFloor(floor: FloorLayout): FloorLayout {
  const items = floor.items
    .filter((item) => finite(item.width) && finite(item.depth) && finite(item.height) && finite(item.rotation) && finite(item.position?.x) && finite(item.position?.z) && item.width > 0 && item.depth > 0)
    .sort((a, b) => (itemKey(a) < itemKey(b) ? -1 : itemKey(a) > itemKey(b) ? 1 : 0));
  const walls = (floor.interiorWalls ?? [])
    .filter((w) => [w.x1, w.z1, w.x2, w.z2].every((v) => Number.isFinite(v)))
    .sort((a, b) => (wallKey(a) < wallKey(b) ? -1 : wallKey(a) > wallKey(b) ? 1 : 0));
  return { ...floor, items, interiorWalls: walls };
}

/** Whether a footprint is one the walk can be laid on: finite, positive, no larger than any lot. */
export function walkableFootprint(layout: Pick<RoomLayout, 'width' | 'height'>): boolean {
  const ok = (v: number) => Number.isFinite(v) && v > 0 && v <= MAX_FOOTPRINT;
  return ok(layout.width) && ok(layout.height);
}

const SEAT_ONLY: ReadonlySet<string> = new Set(['sofa', 'loveseat', 'corner-sofa']);
const WASH_FIXTURES: ReadonlySet<string> = new Set(['toilet', 'shower', 'corner-shower', 'bathtub', 'freestanding-bath', 'bathroom-sink', 'double-vanity', 'level-access-shower']);

function storeyRooms(layout: RoomLayout, index: number): HouseRoom[] {
  const floor = layout.floors[index]!;
  const placed = floor.items.filter((item) => item.position);
  const furniture = placed.filter((item) => item.type !== 'door' && item.type !== 'window');
  const windows = placed.filter((item) => item.type === 'window');
  return floorRooms(layout, index).map((room, i) => {
    const shape = regionShape(room);
    const items = itemsInZone(shape, furniture);
    const holes = (room.holes ?? []).reduce((sum, ring) => sum + Math.abs(ringArea(ring)), 0);
    const sideA = shape.w;
    const sideB = shape.d;
    return {
      key: `${index}:${i}`,
      floor: index,
      shape,
      // A toilet with a shower and no basin is still a bathroom.
      type: classifyRoom(items) ?? (items.some((item) => item.type === 'toilet' || WASH_FIXTURES.has(item.type)) && items.every((item) => WASH_FIXTURES.has(item.type) || !isLivingThing(item.type)) ? 'bathroom' : null),
      area: Math.max(0, Math.abs(ringArea(room.outline)) - holes),
      items,
      windows: windows.filter((w) => onZoneEdge(shape, w.position!, WINDOW_EDGE_REACH)).length,
      doors: [],
      short: Math.min(sideA, sideB),
      long: Math.max(sideA, sideB),
    };
  });
}

/** A bed people sleep in: every `…bed` type but the pet's (#1123). */
export function isPeoplesBed(type: string): boolean {
  return /(^|-)bed$/.test(type) && type !== 'pet-bed';
}

/** Things that make a space somewhere to live, not to wash. */
function isLivingThing(type: string): boolean {
  return isPeoplesBed(type) || ['sofa', 'loveseat', 'corner-sofa', 'fridge', 'american-fridge', 'stove', 'oven-tower', 'dining-table', 'tv', 'desk'].includes(type);
}

/**
 * A landing or a hall with one seat in it is a way through, not a living
 * room: a living room is a seat and something more, unless it is a plain
 * room off the rest (few doors, no stairs).
 */
function circulation(room: HouseRoom, stairEnds: readonly Place[], stairItems: readonly FurnitureItem[]): boolean {
  if (room.type !== 'living') return false;
  // A seat with a rug or a small table by it is still a landing; a TV or a second seat makes a living room.
  const seats = room.items.filter((item) => SEAT_ONLY.has(item.type) || item.type === 'armchair' || item.type === 'recliner').length;
  if (seats > 1 || room.items.some((item) => item.type === 'tv' || item.type === 'fireplace')) return false;
  const stairs = stairEnds.some((end) => end.floor === room.floor && zoneContains(room.shape, end.x, end.z)) || stairItems.some((item) => zoneContains(room.shape, item.position!.x, item.position!.z));
  return stairs || room.doors.length >= 3;
}

function storeyDoors(floor: FloorLayout, index: number, rooms: HouseRoom[]): HouseDoor[] {
  const doors: HouseDoor[] = [];
  for (const item of floor.items) {
    if (item.type !== 'door' || !item.position) continue;
    const { into } = openingAxes(item as PlacedItem);
    const side = (sign: number): HouseRoom | null => {
      const x = item.position!.x + into.x * DOOR_SIDE * sign;
      const z = item.position!.z + into.z * DOOR_SIDE * sign;
      return rooms.find((room) => zoneContains(room.shape, x, z)) ?? null;
    };
    const sides = [side(1), side(-1)] as const;
    if (sides[0] === null && sides[1] === null) continue;
    doors.push({ item, floor: index, sides });
    for (const room of sides) if (room && !room.doors.includes(item.id)) (room.doors as string[]).push(item.id);
  }
  return doors;
}

/** Whether segment ab crosses segment cd (touching ends don't count). */
export function segmentsCross(ax: number, az: number, bx: number, bz: number, cx: number, cz: number, dx: number, dz: number): boolean {
  const side = (px: number, pz: number, qx: number, qz: number, rx: number, rz: number) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px);
  const d1 = side(cx, cz, dx, dz, ax, az);
  const d2 = side(cx, cz, dx, dz, bx, bz);
  const d3 = side(ax, az, bx, bz, cx, cz);
  const d4 = side(ax, az, bx, bz, dx, dz);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

/**
 * Build the world for a house. The ground storey's lot is walked as the
 * live walkers walk it, the garden open (the day is clear).
 */
export function buildHouseWorld(given: RoomLayout): HouseWorld {
  const layout: RoomLayout = { ...given, floors: given.floors.map(canonicalFloor) };
  const building: NpcBuilding = layout;
  const storeys: HouseStorey[] = layout.floors.map((floor, index) => {
    const keepOut = floorKeepOut(building, index);
    const outdoor = gardenNavInput(building, index);
    const nav = buildNpcNav({ items: floor.items, interiorWalls: floor.interiorWalls ?? [], keepOut, roomWidth: layout.width, roomDepth: layout.height, outdoor });
    if (nav) nav.outdoorOpen = true;
    const seats = findNpcSeats(floor.items, nav ? { isFree: (x, z) => isFreeAt(nav, x, z), blockers: nav.colliders } : undefined);
    if (nav?.outdoor) seats.push(...findGardenSeats(floor.items));
    let spots = findNeedSpots(floor.items, seats);
    if (nav?.outdoor) spots = [...spots, ...findGardenSpots(floor.items, seats, nav)];
    // Something facing a partition is used from the far side of it by nobody: the walk to it must not cross a wall.
    const walls = floor.interiorWalls ?? [];
    const byId = new Map(floor.items.map((item) => [item.id, item]));
    spots = spots.filter((spot) => {
      const at = byId.get(spot.itemId)?.position;
      if (!at) return true;
      if (walls.some((w) => segmentsCross(at.x, at.z, spot.x, spot.z, w.x1, w.z1, w.x2, w.z2))) return false;
      // Nor through the shell: an indoor thing used from outside, or an outdoor one from in.
      return isInsideBuilding(layout, at.x, at.z) === isInsideBuilding(layout, spot.x, spot.z);
    });
    const rooms = storeyRooms(layout, index);
    const doors = storeyDoors(floor, index, rooms);
    return { index, floor, nav, seats, spots, rooms, doors };
  });

  const stairs: StairLink[] = [];
  layout.floors.forEach((floor, index) => {
    if (index + 1 >= layout.floors.length) return;
    for (const item of floor.items) {
      if (item.type !== 'stairs' || !item.position) continue;
      const ends = stairEnds(item, floor);
      stairs.push({ itemId: item.id, lower: { floor: index, ...ends.lower }, upper: { floor: index + 1, ...ends.upper }, length: ends.length });
    }
  });
  // Halls and landings with a lone seat are ways through (#1023 review).
  const ends = stairs.flatMap((flight) => [flight.lower, flight.upper]);
  for (const storey of storeys) {
    const flights = storey.floor.items.filter((item) => item.type === 'stairs' && item.position);
    for (const room of storey.rooms) if (circulation(room, ends, flights)) (room as { type: RoomType | null }).type = null;
  }

  const buffer = new Float32Array(PATH_POINTS * 2);
  const legs = new Map<string, number>();

  /** The free cell a walker at a point stands in, or -1. */
  const cellOf = (place: Place): number => {
    const nav = storeys[place.floor]?.nav;
    if (!nav || nav.freeCount === 0) return -1;
    const cell = cellAt(nav, place.x, place.z);
    return nav.walkable[cell] === 1 ? cell : nearestFreeCell(nav, place.x, place.z);
  };
  const regions = new Map<string, number>();
  const regionOf = (place: Place): number => {
    const key = `${place.floor}:${place.x}:${place.z}`;
    const known = regions.get(key);
    if (known !== undefined) return known;
    const nav = storeys[place.floor]?.nav;
    const cell = cellOf(place);
    // A point whose nearest free floor is out of reach (a shelf walled into a closet) can't be got to.
    // Never snapped across a wall: a toilet boxed in behind a partition stays out of reach.
    const walls = storeys[place.floor]?.floor.interiorWalls ?? [];
    const near =
      nav !== null &&
      nav !== undefined &&
      cell >= 0 &&
      Math.hypot(cellX(nav, cell) - place.x, cellZ(nav, cell) - place.z) <= SNAP_REACH &&
      !walls.some((w) => segmentsCross(place.x, place.z, cellX(nav, cell), cellZ(nav, cell), w.x1, w.z1, w.x2, w.z2));
    const region = near ? nav.region[cell]! : -1;
    regions.set(key, region);
    return region;
  };

  /** A walk on one storey (m), Infinity when its regions differ. */
  const leg = (floor: number, from: Place, to: Place): number => {
    const nav = storeys[floor]?.nav;
    if (!nav) return Number.POSITIVE_INFINITY;
    const a = cellOf(from);
    const b = cellOf(to);
    if (a < 0 || b < 0 || nav.region[a] !== nav.region[b]) return Number.POSITIVE_INFINITY;
    if (a === b) return Math.hypot(to.x - from.x, to.z - from.z);
    // A storey too large to path on cheaply: the walk is the straight line and a quarter for the way round.
    if (nav.inner > EXACT_CELLS) return Math.hypot(cellX(nav, b) - cellX(nav, a), cellZ(nav, b) - cellZ(nav, a)) * DETOUR;
    const key = `${floor}:${a}:${b}`;
    const known = legs.get(key);
    if (known !== undefined) return known;
    const sx = cellX(nav, a);
    const sz = cellZ(nav, a);
    const count = findNpcPath(nav, sx, sz, b, buffer);
    let length = Number.POSITIVE_INFINITY;
    if (count > 0) {
      length = 0;
      let px = sx;
      let pz = sz;
      for (let i = 0; i < count; i++) {
        const x = buffer[i * 2]!;
        const z = buffer[i * 2 + 1]!;
        length += Math.hypot(x - px, z - pz);
        px = x;
        pz = z;
      }
      // A route longer than the buffer ended early: finish it as the crow flies.
      length += Math.hypot(cellX(nav, b) - px, cellZ(nav, b) - pz);
    }
    legs.set(key, length);
    legs.set(`${floor}:${b}:${a}`, length);
    return length;
  };

  /**
   * Shortest walk over the storeys: Dijkstra over the two ends of every
   * flight, each storey's legs walked on its nav.
   */
  const distance = (from: Place, to: Place): number => {
    if (from.floor === to.floor) {
      const direct = leg(from.floor, from, to);
      if (Number.isFinite(direct) || stairs.length === 0) return direct;
    }
    if (stairs.length === 0) return Number.POSITIVE_INFINITY;
    // Nodes: each flight's lower and upper end.
    const nodes: Place[] = stairs.flatMap((s) => [s.lower, s.upper]);
    const best = nodes.map((node) => (node.floor === from.floor ? leg(from.floor, from, node) : Number.POSITIVE_INFINITY));
    const done = nodes.map(() => false);
    let answer = from.floor === to.floor ? leg(from.floor, from, to) : Number.POSITIVE_INFINITY;
    for (;;) {
      let next = -1;
      for (let i = 0; i < nodes.length; i++) if (!done[i] && Number.isFinite(best[i]!) && (next < 0 || best[i]! < best[next]!)) next = i;
      if (next < 0 || best[next]! >= answer) break;
      done[next] = true;
      const node = nodes[next]!;
      const here = best[next]!;
      if (node.floor === to.floor) answer = Math.min(answer, here + leg(node.floor, node, to));
      // Up or down its own flight.
      const other = next ^ 1;
      const flight = stairs[next >> 1]!.length;
      if (!done[other] && here + flight < best[other]!) best[other] = here + flight;
      // On along its storey to another flight's end.
      for (let i = 0; i < nodes.length; i++) {
        if (done[i] || i === other || nodes[i]!.floor !== node.floor) continue;
        const via = here + leg(node.floor, node, nodes[i]!);
        if (via < best[i]!) best[i] = via;
      }
    }
    return answer;
  };

  // Which (storey, region) pairs the flights join, for `reaches`.
  const regionLinks = new Map<string, Set<string>>();
  const link = (a: string, b: string) => {
    if (!regionLinks.has(a)) regionLinks.set(a, new Set());
    regionLinks.get(a)!.add(b);
  };
  for (const flight of stairs) {
    const a = `${flight.lower.floor}:${regionOf(flight.lower)}`;
    const b = `${flight.upper.floor}:${regionOf(flight.upper)}`;
    if (a.endsWith(':-1') || b.endsWith(':-1')) continue;
    link(a, b);
    link(b, a);
  }
  const reachCache = new Map<string, Set<string>>();
  const reachable = (start: string): Set<string> => {
    const known = reachCache.get(start);
    if (known) return known;
    const seen = new Set([start]);
    const queue = [start];
    while (queue.length > 0) {
      for (const next of regionLinks.get(queue.pop()!) ?? []) {
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    reachCache.set(start, seen);
    return seen;
  };
  const reaches = (from: Place, to: Place): boolean => {
    const a = regionOf(from);
    const b = regionOf(to);
    if (a < 0 || b < 0) return false;
    return reachable(`${from.floor}:${a}`).has(`${to.floor}:${b}`);
  };

  const roomAt = (place: Place): HouseRoom | null =>
    storeys[place.floor]?.rooms.find((room) => zoneContains(room.shape, place.x, place.z)) ?? null;
  const outside = (place: Place): boolean => !isInsideBuilding(layout, place.x, place.z);

  return { layout, storeys, stairs, distance, reaches, roomAt, outside };
}

/** Where a need spot is, as a place. */
export function spotPlace(floor: number, spot: Pick<NeedSpot, 'x' | 'z'>): Place {
  return { floor, x: spot.x, z: spot.z };
}
