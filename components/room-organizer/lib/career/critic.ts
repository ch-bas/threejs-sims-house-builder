/**
 * The house critic (#1024): what a household would notice about a plan
 * before living a day in it, good and bad. Long walks between things that
 * belong together (a bed and the toilet, the stove and the table), a seat
 * facing the TV, the worktop's length, daylight, the privacy of bedrooms and
 * bathrooms, doors that swing into each other or into furniture, dead-end
 * corridors, cramped rooms, the table's seats, and what nobody can reach.
 *
 * Pure: it reads the house world (lib/career/house-world.ts) and the
 * household's size, never the clock or randomness. Each finding names its
 * kind (a key of the `careerMoveIn` namespace, `lib/career/move-in-text.ts`
 * words it), a signed weight for the rating, plain params and the items it
 * is about, so a walker who uses one of them can voice it (lib/career/move-in.ts).
 */

import { blockedDoorIds, doorSwingBlockedBy } from '../door-clearance';
import { isInsideBuilding } from '../footprint';
import { footprintArea } from '../geometry';
import { splitsRooms } from '../half-walls';
import { isBedType } from '../npc-seats';
import { doorSwings, openingAxes, type DoorSwing, type PlacedItem } from '../plan-export/plan-geometry';
import { MAX_ROOM_COVERAGE, type RoomType } from '../room-score';
import { interiorWallHeight } from '../storeys';
import { ENTRANCE_DOOR_ID, entrancePlanOutline } from '../street';
import { isPeoplesBed, segmentsCross, spotPlace, type HouseRoom, type HouseWorld, type Place } from './house-world';
import type { NeedSpot } from '../npc-needs';
import type { FurnitureItem } from '../types';
import type { HouseFinding } from './types';

/** Every kind of finding the critic makes. */
export const CRITIC_KINDS = [
  'longWalkToToilet',
  'toiletNearBeds',
  'kitchenFarFromTable',
  'kitchenNearTable',
  'seatFacesTv',
  'tvNoSeat',
  'worktopShort',
  'worktopGenerous',
  'darkRoom',
  'brightRoom',
  'bedroomOffLiving',
  'privateBedrooms',
  'bathroomOffLiving',
  'doorsClash',
  'doorBlocked',
  'deadEndCorridor',
  'crampedRoom',
  'unreachableSpot',
  'storeyCutOff',
  'noToiletOnFloor',
  'noTable',
  'tableTooSmall',
  'tableSeatsEveryone',
  'noToilet',
  'openToilet',
  'noFrontDoor',
  'bedInOpenSpace',
] as const;

/** Findings no house earns more than one star with (#1023 review): nowhere to go, nowhere to get in. */
export const DEALBREAKERS: ReadonlySet<string> = new Set(['noToilet', 'noFrontDoor', 'storeyCutOff', 'couldNotEat', 'couldNotWash']);

export type CriticKind = (typeof CRITIC_KINDS)[number];

/** Beyond this walk (m) from a bed to the nearest toilet, the night is long. */
export const TOILET_FAR = 12;
/** Every bed within this of a toilet (m) is a strength. */
export const TOILET_NEAR = 7;
/** Beyond this walk (m) from the stove to the table, dinner goes cold. */
export const TABLE_FAR = 8;
export const TABLE_NEAR = 4.5;
/** Worktop (m) under which a kitchen is tiny, and at which it is generous. */
export const WORKTOP_SHORT = 1.2;
export const WORKTOP_GENEROUS = 2.4;
/** How far either side of a door its two sides are looked at (m). */
const DOOR_REACH = 0.5;
/** A TV is watched from up to this far (m), as the walkers watch it (lib/npc-needs). */
const TV_RANGE = 4.5;
/** Without walls round the kitchen, worktop within this of the stove counts (m). */
const WORKTOP_REACH = 3.5;
/** A corridor: no wider than this (m), at least this long, and this much longer than wide. */
const CORRIDOR_WIDTH = 1.6;
const CORRIDOR_LENGTH = 3;
const CORRIDOR_ASPECT = 2.2;

const LIVING_THINGS: ReadonlySet<string> = new Set(['sofa', 'loveseat', 'corner-sofa', 'fridge', 'american-fridge', 'stove', 'oven-tower', 'dining-table', 'bunk-bed']);
const KITCHEN_THINGS: ReadonlySet<string> = new Set(['fridge', 'american-fridge', 'stove', 'oven-tower', 'dining-table', 'kitchen-sink', 'counter']);
const WORKTOP_TYPES: ReadonlySet<string> = new Set(['counter', 'kitchen-sink', 'corner-counter', 'kitchen-island', 'dishwasher']);
const COOKER_TYPES: ReadonlySet<string> = new Set(['stove', 'oven-tower']);
const FOOD_TYPES: ReadonlySet<string> = new Set(['stove', 'oven-tower', 'fridge', 'american-fridge']);
const LIVING_TYPES: ReadonlySet<RoomType> = new Set(['living', 'kitchen', 'dining']);
const LIT_TYPES: ReadonlySet<RoomType> = new Set(['living', 'kitchen', 'dining', 'bedroom', 'study']);
const BRIGHT_TYPES: ReadonlySet<RoomType> = new Set(['living', 'kitchen', 'dining']);

function finding(kind: CriticKind, tone: 'good' | 'bad', weight: number, params: Record<string, string | number> = {}, itemIds?: readonly string[]): HouseFinding {
  return { kind, tone, weight, params, ...(itemIds && itemIds.length > 0 ? { itemIds } : {}) };
}

interface FloorSpot {
  readonly floor: number;
  readonly spot: NeedSpot;
}

function allSpots(world: HouseWorld): FloorSpot[] {
  return world.storeys.flatMap((storey) => storey.spots.map((spot) => ({ floor: storey.index, spot })));
}

/** The nearest of `targets` from a place, by the walk; Infinity when none is reachable. */
function nearest(world: HouseWorld, from: Place, targets: readonly FloorSpot[]): { metres: number; to: FloorSpot | null } {
  let metres = Number.POSITIVE_INFINITY;
  let to: FloorSpot | null = null;
  for (const target of targets) {
    const place = spotPlace(target.floor, target.spot);
    if (!world.reaches(from, place)) continue;
    const d = world.distance(from, place);
    if (d < metres) {
      metres = d;
      to = target;
    }
  }
  return { metres, to };
}

/** One spot per item: the first, so a sofa's three places count once. */
function perItem(spots: readonly FloorSpot[]): FloorSpot[] {
  const seen = new Set<string>();
  return spots.filter(({ spot }) => (seen.has(spot.itemId) ? false : (seen.add(spot.itemId), true)));
}

/** Bed to toilet (#1024): the worst bed's walk, or a strength when every bed is near one. */
function toiletWalks(world: HouseWorld, spots: readonly FloorSpot[]): HouseFinding[] {
  const toilets = spots.filter(({ spot }) => spot.itemType === 'toilet');
  const beds = perItem(spots.filter(({ spot }) => spot.need === 'energy' && isBedType(spot.itemType)));
  if (toilets.length === 0 || beds.length === 0) return [];
  let worst = -1;
  let worstBed: FloorSpot | null = null;
  let worstToilet: FloorSpot | null = null;
  for (const bed of beds) {
    const { metres, to } = nearest(world, spotPlace(bed.floor, bed.spot), toilets);
    if (!Number.isFinite(metres)) continue;
    if (metres > worst) {
      worst = metres;
      worstBed = bed;
      worstToilet = to;
    }
  }
  if (!worstBed || !worstToilet) return [];
  const ids = [worstBed.spot.itemId, worstToilet.spot.itemId];
  if (worst > TOILET_FAR) return [finding('longWalkToToilet', 'bad', -5, { metres: Math.round(worst) }, ids)];
  if (worst <= TOILET_NEAR) return [finding('toiletNearBeds', 'good', 2, { metres: Math.round(worst) }, ids)];
  return [];
}

/** Stove to table: dinner carried far, or close at hand. */
function tableWalks(world: HouseWorld, spots: readonly FloorSpot[]): HouseFinding[] {
  const cookers = perItem(spots.filter(({ spot }) => FOOD_TYPES.has(spot.itemType) && !spot.meal));
  const seats = spots.filter(({ spot }) => spot.meal);
  if (cookers.length === 0 || seats.length === 0) return [];
  // The cooker that is nearest a table: a second fridge in the garage doesn't spoil the kitchen.
  let best = Number.POSITIVE_INFINITY;
  let ids: string[] = [];
  for (const cooker of cookers) {
    const { metres, to } = nearest(world, spotPlace(cooker.floor, cooker.spot), seats);
    if (to && metres < best) {
      best = metres;
      ids = [cooker.spot.itemId, to.spot.itemId];
    }
  }
  if (!Number.isFinite(best)) return [];
  if (best > TABLE_FAR) return [finding('kitchenFarFromTable', 'bad', -4, { metres: Math.round(best) }, ids)];
  if (best <= TABLE_NEAR) return [finding('kitchenNearTable', 'good', 2, { metres: Math.round(best) }, ids)];
  return [];
}

/** A seat facing every TV, or a TV nobody watches from a seat. */
function tvSeats(world: HouseWorld): HouseFinding[] {
  const out: HouseFinding[] = [];
  for (const storey of world.storeys) {
    // A half wall you see over (#1178) hides no screen.
    const full = interiorWallHeight(storey.floor);
    const walls = (storey.floor.interiorWalls ?? []).filter((wall) => splitsRooms(wall, full));
    for (const tv of storey.floor.items) {
      if (tv.type !== 'tv' || !tv.position) continue;
      const at = tv.position;
      // The screen must face the seat, with no partition between: a TV turned to the wall, or behind one, is watched by nobody.
      const sees = (x: number, z: number) => {
        const r = tv.rotation ?? 0;
        return (x - at.x) * Math.sin(r) + (z - at.z) * Math.cos(r) > 0 && !walls.some((w) => segmentsCross(at.x, at.z, x, z, w.x1, w.z1, w.x2, w.z2));
      };
      const watched = storey.spots.filter((spot) => spot.seatKey !== null && spot.key.startsWith(`${tv.id}>`) && sees(spot.x, spot.z));
      if (watched.length > 0) {
        const seatIds = [...new Set(watched.map((spot) => spot.seatKey!.split(':')[0]!))];
        out.push(finding('seatFacesTv', 'good', 3, { seats: watched.length }, [tv.id, ...seatIds]));
        continue;
      }
      // Watched from bed is fine: neither praise nor complaint.
      const fromBed = storey.seats.some((seat) => {
        if (!isBedType(seat.itemType)) return false;
        const dx = at.x - seat.x;
        const dz = at.z - seat.z;
        const d = Math.hypot(dx, dz);
        return d > 0 && d <= TV_RANGE && (dx * Math.sin(seat.rotation) + dz * Math.cos(seat.rotation)) / d > 0.3 && sees(seat.x, seat.z);
      });
      if (!fromBed) out.push(finding('tvNoSeat', 'bad', -3, {}, [tv.id]));
    }
  }
  return out;
}


/** The kitchen's worktop: in the stove's room, or near it in an open plan. */
function worktops(world: HouseWorld): HouseFinding[] {
  // The best-equipped cooker is the kitchen: an oven tower in the utility room doesn't make the kitchen tiny.
  let best: { length: number; ids: string[] } | null = null;
  for (const storey of world.storeys) {
    for (const cooker of storey.floor.items) {
      if (!COOKER_TYPES.has(cooker.type) || !cooker.position) continue;
      const room = world.roomAt({ floor: storey.index, ...cooker.position });
      const walled = room !== null && storey.rooms.length > 1;
      const tops = storey.floor.items.filter(
        (item) =>
          item.position &&
          WORKTOP_TYPES.has(item.type) &&
          (walled ? room.items.includes(item) : Math.hypot(item.position.x - cooker.position!.x, item.position.z - cooker.position!.z) <= WORKTOP_REACH)
      );
      const length = tops.reduce((sum, item) => sum + item.width, 0);
      if (!best || length > best.length) best = { length, ids: [cooker.id, ...tops.map((item) => item.id)] };
    }
  }
  if (!best) return [];
  const metres = Math.round(best.length * 10) / 10;
  if (best.length < WORKTOP_SHORT) return [finding('worktopShort', 'bad', -4, { metres }, best.ids)];
  if (best.length >= WORKTOP_GENEROUS) return [finding('worktopGenerous', 'good', 3, { metres }, best.ids)];
  return [];
}

/** The toilet: is there one anybody can get to, and is it behind a door of its own? */
function toilets(world: HouseWorld, household: number): HouseFinding[] {
  const out: HouseFinding[] = [];
  const home = homePlace(world);
  let usable = false;
  for (const storey of world.storeys) {
    for (const toilet of storey.floor.items) {
      if (toilet.type !== 'toilet' || !toilet.position) continue;
      // A toilet boxed in behind walls, or facing a partition, is no toilet (#1024 review).
      if (home && storey.spots.some((spot) => spot.itemId === toilet.id && world.reaches(home, spotPlace(storey.index, spot)))) usable = true;
      const room = world.roomAt({ floor: storey.index, ...toilet.position });
      // In the open: no walls of its own, or sharing them with beds, the kitchen or the sofa.
      if (!room || room.type !== 'bathroom' || room.items.some((item) => LIVING_THINGS.has(item.type) || isBedType(item.type))) {
        out.push(finding('openToilet', 'bad', -8, {}, [toilet.id]));
      }
    }
  }
  if (!usable && household > 0) out.push(finding('noToilet', 'bad', -15));
  return out;
}

/**
 * A way in from outside (#1024 review): the porch, or a door on the ground
 * storey's outline with the open lot on one side (not a party wall) and,
 * on the other, a room the household lives in. A door alone in the garden,
 * upstairs, or into a sealed closet is no way in.
 */
function wayIn(world: HouseWorld): HouseFinding[] {
  const layout = world.layout;
  const home = homePlace(world);
  const ground = world.storeys[0];
  if (!home || !ground) return [finding('noFrontDoor', 'bad', -15)];
  // The porch is a way in only while its door stands and leads to rooms the household reaches (#1024 review).
  const porchDoor = world.storeys.some((storey) => {
    const recess = entrancePlanOutline(layout, storey.index);
    const door = storey.floor.items.find((item) => item.id === ENTRANCE_DOOR_ID && item.type === 'door' && item.position);
    if (!recess || !door) return false;
    const { into } = openingAxes(door as PlacedItem);
    const inPorch = (p: { x: number; z: number }) =>
      p.x >= Math.min(recess.x0, recess.x1) && p.x <= Math.max(recess.x0, recess.x1) && p.z >= Math.min(recess.frontZ, recess.backZ) && p.z <= Math.max(recess.frontZ, recess.backZ);
    return [1, -1].some((sign) => {
      const p = { x: door.position!.x + into.x * DOOR_REACH * sign, z: door.position!.z + into.z * DOOR_REACH * sign };
      return isInsideBuilding(layout, p.x, p.z) && !inPorch(p) && world.reaches(home, { floor: storey.index, ...p });
    });
  });
  if (porchDoor) return [];
  const party = (x: number) => (x > layout.width / 2 && layout.neighbours?.east === true) || (x < -layout.width / 2 && layout.neighbours?.west === true);
  const open = ground.floor.items.some((door) => {
    if (door.type !== 'door' || !door.position) return false;
    const { into } = openingAxes(door as PlacedItem);
    const sides = [1, -1].map((sign) => ({ x: door.position!.x + into.x * DOOR_REACH * sign, z: door.position!.z + into.z * DOOR_REACH * sign }));
    const inside = sides.find((p) => isInsideBuilding(layout, p.x, p.z));
    const outside = sides.find((p) => !isInsideBuilding(layout, p.x, p.z));
    return inside !== undefined && outside !== undefined && !party(outside.x) && world.reaches(home, { floor: 0, ...inside });
  });
  return open ? [] : [finding('noFrontDoor', 'bad', -15)];
}

/** A bed in the same open space as the kitchen or the table. */
function openBeds(world: HouseWorld): HouseFinding[] {
  const out: HouseFinding[] = [];
  for (const storey of world.storeys) {
    for (const room of storey.rooms) {
      const beds = room.items.filter((item) => isPeoplesBed(item.type));
      if (beds.length > 0 && room.items.some((item) => KITCHEN_THINGS.has(item.type))) {
        out.push(finding('bedInOpenSpace', 'bad', -4, {}, beds.map((bed) => bed.id)));
      }
    }
  }
  return out;
}

/** Daylight: a lived-in room without a window, or a bright one with two or more. */
function daylight(world: HouseWorld): HouseFinding[] {
  const out: HouseFinding[] = [];
  for (const storey of world.storeys) {
    for (const room of storey.rooms) {
      if (room.type === null || !LIT_TYPES.has(room.type)) continue;
      const ids = room.items.map((item) => item.id);
      if (room.windows === 0) out.push(finding('darkRoom', 'bad', -3, { room: room.type }, ids));
      else if (room.windows >= 2 && BRIGHT_TYPES.has(room.type)) out.push(finding('brightRoom', 'good', 2, { room: room.type }, ids));
    }
  }
  return out;
}

/** Privacy: bedrooms and bathrooms that open straight onto the living space. */
function privacy(world: HouseWorld): HouseFinding[] {
  const out: HouseFinding[] = [];
  let bedrooms = 0;
  let exposed = 0;
  for (const storey of world.storeys) {
    bedrooms += storey.rooms.filter((room) => room.type === 'bedroom' && room.doors.length > 0 && storey.rooms.length > 1).length;
    for (const door of storey.doors) {
      const [a, b] = door.sides;
      if (!a || !b) continue;
      const pair = (x: HouseRoom, y: HouseRoom, type: RoomType): HouseRoom | null => (x.type === type && y.type !== null && LIVING_TYPES.has(y.type) ? y : null);
      const bedroomOnto = pair(a, b, 'bedroom') ?? pair(b, a, 'bedroom');
      if (bedroomOnto) {
        exposed++;
        out.push(finding('bedroomOffLiving', 'bad', -4, { room: bedroomOnto.type! }, [door.item.id]));
      }
      const bathroomOnto = pair(a, b, 'bathroom') ?? pair(b, a, 'bathroom');
      if (bathroomOnto) out.push(finding('bathroomOffLiving', 'bad', -4, { room: bathroomOnto.type! }, [door.item.id]));
    }
  }
  if (bedrooms > 0 && exposed === 0) out.push(finding('privateBedrooms', 'good', 2, { count: bedrooms }));
  return out;
}

/** Whether a point is inside a door's swing (its quarter disc). */
function inSwing(swing: DoorSwing, x: number, z: number): boolean {
  const { hinge, strike, leafTip } = swing;
  const radius = Math.hypot(strike.x - hinge.x, strike.z - hinge.z);
  const dx = x - hinge.x;
  const dz = z - hinge.z;
  if (radius === 0 || dx * dx + dz * dz > radius * radius) return false;
  return dx * (strike.x - hinge.x) + dz * (strike.z - hinge.z) >= 0 && dx * (leafTip.x - hinge.x) + dz * (leafTip.z - hinge.z) >= 0;
}

/** Whether two swings share floor: sampled over the first one's quarter disc. */
function swingsMeet(a: DoorSwing, b: DoorSwing): boolean {
  const radius = Math.hypot(a.strike.x - a.hinge.x, a.strike.z - a.hinge.z);
  if (radius === 0) return false;
  const ux = { x: (a.strike.x - a.hinge.x) / radius, z: (a.strike.z - a.hinge.z) / radius };
  const vx = { x: (a.leafTip.x - a.hinge.x) / radius, z: (a.leafTip.z - a.hinge.z) / radius };
  const STEPS = 8;
  for (let i = 1; i <= STEPS; i++) {
    for (let j = 0; j <= STEPS; j++) {
      const r = (radius * i) / STEPS;
      const angle = (Math.PI / 2) * (j / STEPS);
      const x = a.hinge.x + (ux.x * Math.cos(angle) + vx.x * Math.sin(angle)) * r * 0.98;
      const z = a.hinge.z + (ux.z * Math.cos(angle) + vx.z * Math.sin(angle)) * r * 0.98;
      if (inSwing(b, x, z)) return true;
    }
  }
  return false;
}

/** Doors whose leaves meet, and doors that can't open for the furniture. */
function doors(world: HouseWorld): HouseFinding[] {
  const out: HouseFinding[] = [];
  for (const storey of world.storeys) {
    const placed = storey.floor.items.filter((item): item is PlacedItem => item.type === 'door' && item.position !== undefined);
    const swings = placed.map((door) => doorSwings(door));
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        if (swings[i]!.some((a) => swings[j]!.some((b) => swingsMeet(a, b) || swingsMeet(b, a)))) {
          out.push(finding('doorsClash', 'bad', -3, {}, [placed[i]!.id, placed[j]!.id]));
        }
      }
    }
    for (const id of blockedDoorIds(storey.floor.items, world.layout)) {
      const door = storey.floor.items.find((item) => item.id === id)!;
      const blockers = doorSwingBlockedBy(door, storey.floor.items, world.layout);
      out.push(finding('doorBlocked', 'bad', -3, {}, [id, ...blockers.map((item) => item.id)]));
    }
  }
  return out;
}

/** A long narrow room with one way in and nothing in it: a corridor going nowhere. */
function deadEnds(world: HouseWorld): HouseFinding[] {
  const out: HouseFinding[] = [];
  const stairEnds = world.stairs.flatMap((flight) => [flight.lower, flight.upper]);
  for (const storey of world.storeys) {
    if (storey.rooms.length < 2) continue;
    for (const room of storey.rooms) {
      if (room.type !== null || room.short > CORRIDOR_WIDTH || room.long < CORRIDOR_LENGTH || room.long < room.short * CORRIDOR_ASPECT) continue;
      if (room.doors.length > 1) continue;
      if (stairEnds.some((end) => end.floor === storey.index && world.roomAt(end) === room)) continue;
      if (storey.floor.items.some((item) => item.type === 'stairs' && item.position && world.roomAt({ floor: storey.index, ...item.position }) === room)) continue;
      out.push(finding('deadEndCorridor', 'bad', -2, { metres: Math.round(room.long * 10) / 10 }, room.doors));
    }
  }
  return out;
}

/** A typed room whose furniture covers too much of its floor. */
function cramped(world: HouseWorld): HouseFinding[] {
  const out: HouseFinding[] = [];
  for (const storey of world.storeys) {
    for (const room of storey.rooms) {
      if (room.type === null || room.area <= 0) continue;
      const covered = footprintArea(room.items.filter((item) => item.type !== 'rug'));
      if (covered >= room.area * MAX_ROOM_COVERAGE) out.push(finding('crampedRoom', 'bad', -3, { room: room.type }, room.items.map((item) => item.id)));
    }
  }
  return out;
}

/**
 * Where the household lives from: the ground storey's largest indoor
 * region, at its first free cell. Null for a house with no floor to stand on.
 */
export function homePlace(world: HouseWorld): Place | null {
  for (const storey of world.storeys) {
    const nav = storey.nav;
    if (!nav || nav.indoorFreeCount === 0) continue;
    const sizes = new Map<number, number>();
    for (let i = 0; i < nav.indoorFreeCount; i++) {
      const region = nav.region[nav.free[i]!]!;
      sizes.set(region, (sizes.get(region) ?? 0) + 1);
    }
    let region = -1;
    let size = 0;
    for (const [r, n] of sizes) if (n > size) [region, size] = [r, n];
    for (let i = 0; i < nav.indoorFreeCount; i++) {
      const cell = nav.free[i]!;
      if (nav.region[cell] !== region) continue;
      const x = nav.x0 + ((cell % nav.cols) + 0.5) * nav.cellW;
      const z = nav.z0 + (Math.floor(cell / nav.cols) + 0.5) * nav.cellD;
      return { floor: storey.index, x, z };
    }
  }
  return null;
}

/** What nobody reaches: a storey no stairs lead to, a sofa boxed in by the furniture. */
function reach(world: HouseWorld, spots: readonly FloorSpot[]): HouseFinding[] {
  const home = homePlace(world);
  if (!home) return [];
  const out: HouseFinding[] = [];
  const cutOff = new Set<number>();
  for (const storey of world.storeys) {
    if (storey.index === home.floor || storey.spots.length === 0) continue;
    const reached = storey.spots.some((spot) => world.reaches(home, spotPlace(storey.index, spot)));
    if (!reached) {
      cutOff.add(storey.index);
      out.push(finding('storeyCutOff', 'bad', -15, { floor: storey.index }));
    }
  }
  const unreachable = perItem(spots.filter(({ floor, spot }) => !cutOff.has(floor) && !world.reaches(home, spotPlace(floor, spot))));
  for (const { spot } of unreachable) out.push(finding('unreachableSpot', 'bad', -4, { item: spot.itemType }, [spot.itemId]));
  return out;
}

/** A storey with beds and no toilet, in a house that has one elsewhere. */
function toiletPerFloor(world: HouseWorld): HouseFinding[] {
  if (world.storeys.length < 2) return [];
  const has = (items: readonly FurnitureItem[], test: (type: string) => boolean) => items.some((item) => item.position && test(item.type));
  const anyToilet = world.storeys.some((storey) => has(storey.floor.items, (type) => type === 'toilet'));
  if (!anyToilet) return [];
  const out: HouseFinding[] = [];
  for (const storey of world.storeys) {
    const beds = storey.floor.items.filter((item) => item.position && isPeoplesBed(item.type));
    if (beds.length > 0 && !has(storey.floor.items, (type) => type === 'toilet')) {
      out.push(finding('noToiletOnFloor', 'bad', -3, { floor: storey.index }, beds.map((bed) => bed.id)));
    }
  }
  return out;
}

/** The table: is there one, and does it seat the household? */
function table(world: HouseWorld, spots: readonly FloorSpot[], household: number): HouseFinding[] {
  const meals = spots.filter(({ spot }) => spot.meal);
  if (meals.length === 0) {
    const food = spots.some(({ spot }) => FOOD_TYPES.has(spot.itemType));
    return food ? [finding('noTable', 'bad', -4)] : [];
  }
  // Tables pushed together in one room seat their chairs together (#1024 review).
  const tableOf = (spot: NeedSpot) => spot.key.split('>')[0]!;
  const groups = new Map<string, FloorSpot[]>();
  for (const meal of meals) {
    const table = world.storeys[meal.floor]!.floor.items.find((item) => item.id === tableOf(meal.spot));
    const room = table?.position ? world.roomAt({ floor: meal.floor, ...table.position }) : null;
    const key = room ? `room:${room.key}` : `table:${tableOf(meal.spot)}`;
    groups.set(key, [...(groups.get(key) ?? []), meal]);
  }
  let group: FloorSpot[] = [];
  for (const members of groups.values()) if (members.length > group.length) group = members;
  const best = group.length;
  const ids = [...new Set(group.flatMap(({ spot }) => [tableOf(spot), spot.itemId]))];
  if (best < household) return [finding('tableTooSmall', 'bad', -3, { seats: best, people: household }, ids)];
  return [finding('tableSeatsEveryone', 'good', 3, { seats: best, people: household }, ids)];
}

/**
 * Every finding about the house, unsorted. `household` is how many live in
 * it: the table is judged by it.
 */
export function critiqueHouse(world: HouseWorld, household: number): HouseFinding[] {
  const spots = allSpots(world);
  return [
    ...toiletWalks(world, spots),
    ...tableWalks(world, spots),
    ...tvSeats(world),
    ...worktops(world),
    ...daylight(world),
    ...privacy(world),
    ...doors(world),
    ...deadEnds(world),
    ...cramped(world),
    ...reach(world, spots),
    ...toiletPerFloor(world),
    ...table(world, spots, household),
    ...toilets(world, household),
    ...wayIn(world),
    ...openBeds(world),
  ];
}
