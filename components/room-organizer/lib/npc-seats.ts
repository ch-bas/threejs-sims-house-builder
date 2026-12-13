/**
 * Where the walkers (hooks/use-npcs.ts) can sit. Every seat on the floor is
 * reduced to one or more slots: the spot the hips land on, the yaw the sitter
 * faces, and an approach point clear of the seat's own footprint where the
 * walker turns in. Seats face their local +z: the builders in
 * three/builders/builders-seating.ts put every backrest at −z, and a bed's
 * headboard is at −z, so a walker sits on the end of the bed (#617).
 */

import { HIPS_FROM_BACKREST, PERSON_MEASURES, SEAT_FRONT_REACH, SHORTEST, SIT_FEET_FORWARD, type PersonMeasures, SKELETONS, TALLEST } from './person-measures';
import { backrestFace, seatSink, seatSurfaceHeight, solidSeatFront } from './seat-surface';
import type { FurnitureItem } from './types';
import type { WalkCollider } from './walk-collision';

export interface NpcSeat {
  /** Item id plus slot index: stable while the item stays put. */
  key: string;
  itemId: string;
  /** The item's type: what sitting there is for (`lib/npc-needs`). */
  itemType: string;
  /** Where the hips land. */
  x: number;
  z: number;
  /** Yaw the sitter faces (Three's rotation.y; the figure faces +z). */
  rotation: number;
  /** Height of the sitting surface above the floor, metres. */
  seatHeight: number;
  /** How far a sitter sinks into its cushions (`seatSink`, m); absent on a hard seat. */
  sink?: number;
  /**
   * How far in front of the hips the feet may stand to sit down, when that
   * is less than `SIT_FEET_FORWARD`: a table or a desk in front, whose top
   * the standing walker must keep out of. Absent: room enough.
   */
  standRoom?: number;
  /** In front of the seat, outside its footprint. */
  approachX: number;
  approachZ: number;
  /**
   * How many people the whole item takes at once (#907): one per slot, but
   * a bed sleeps one, a double bed (`DOUBLE_BED_WIDTH` or wider) two.
   */
  places: number;
  /**
   * A chair tucked in at a table it faces (#904): its only way in crosses
   * the table, so it is a place to eat and nothing else. The walker pulls
   * it out, coming in from the side or behind; it is no seat to rest in.
   */
  mealOnly?: true;
  /**
   * A table or a desk top in front of the hips (`topInFront`): a sitter
   * there rests the arms on it (#1194). Absent: nothing in front.
   */
  atTop?: true;
  /**
   * #1203: a chair at a table that can be sat down on from its side with
   * the table clips (lib/table-sit): where a walker with them heads for
   * instead of `approachX`/`approachZ`, beside the chair to the sitter's
   * right. Absent: only the way in above (pulled out, drawn in).
   */
  tableIn?: { x: number; z: number };
  /**
   * #1203: and the table stand-up's way out, to the sitter's left, is free
   * too: free floor behind where it stands up, to step back to. Absent: it
   * gets up as from any chair.
   */
  tableOut?: { x: number; z: number };
}

/** What the walkers sit on; how high comes from lib/seat-surface (#623). */
const NPC_SEAT_TYPES: ReadonlySet<string> = new Set([
  'chair', 'dining-chair', 'armchair', 'sofa', 'bench', 'garden-bench', 'bed',
  // Catalogue II (#1031). Not the corner sofa (no single front, like the L-shaped sofa) nor the high chair (a child's).
  'office-chair', 'rocking-chair', 'recliner', 'loveseat', 'chaise-longue', 'ottoman', 'bean-bag', 'dining-bench',
  // Catalogue II (#1032)
  'single-bed', 'day-bed',
  // Catalogue II (#1035)
  'sun-lounger', 'hammock',
  // #1114: the fold-down wall bed, folded down, is a bed.
  'wall-bed',
]);

/**
 * What a walker sleeps in (#907, #1032): one party per bed, two in one at
 * least `DOUBLE_BED_WIDTH` wide. Sleepers sit up (there is no lying pose),
 * so the bunk bed is furniture only: upright on the lower bunk, a head goes
 * through the top one. The cot is a baby's, not a walker's.
 */
const BED_TYPES: ReadonlySet<string> = new Set(['bed', 'single-bed', 'day-bed', 'wall-bed']);

/**
 * Beds slept in along their width, the back against the wall: a day bed's
 * width is its length, so its depth decides whether it sleeps two.
 */
const LENGTHWISE_BEDS: ReadonlySet<string> = new Set(['day-bed']);

/** How many parties a bed sleeps: two when it is double width across the sleeper. */
function bedPlaces(item: FurnitureItem): number {
  const across = LENGTHWISE_BEDS.has(item.type) ? item.depth : item.width;
  return across >= DOUBLE_BED_WIDTH ? 2 : 1;
}

/** Whether walkers and the player sleep in this type: a bed takes one party (`lib/npc-bodies`). */
export function isBedType(type: string): boolean {
  return BED_TYPES.has(type);
}

/** Whether walkers sit on this type, whatever its shape: a corner sofa counts, though `isNpcSeat` passes it over. */
export function isNpcSeatType(type: string): boolean {
  return NPC_SEAT_TYPES.has(type);
}

/**
 * Catalogue II (#1035): seats with this many slots however wide they are,
 * centred along the width: one sits in the middle of a hammock's sag, not
 * at its ends, and one lies on a sun lounger.
 */
const SEAT_SLOTS: Readonly<Record<string, number>> = { hammock: 1, 'sun-lounger': 1 };

/** Seats wide enough for several people get one slot per this many metres. */
const SLOT_WIDTH = 0.65;
/** How far in front of the seat's front edge the walker turns round. */
const APPROACH_GAP = 0.35;
/**
 * Without a backrest the hips sit a little forward of the centre. With one
 * they sit `HIPS_FROM_BACKREST` in front of its inner face, the buttocks
 * against it (lib/person-measures).
 */
const HIP_FORWARD = 0.08;
/** A standing walker keeps this clear (m) of what is in front: half its depth and a little. */
const STAND_CLEARANCE = 0.16;
/** Points tested in front of the hips for `standRoom`, this far apart (m). */
const STAND_STEP = 0.02;
/**
 * Less room than this (m) in front of the hips and a walker would stand on
 * the seat itself to sit down. A chair at a table it faces is pulled out:
 * the walker stands `PULLED_OUT_GAP` in front of the seat's front edge and
 * is drawn in as it sits. A bed is got onto from the side, and any other
 * seat with some room keeps it (the walker is drawn in further); only a
 * seat with none at all, its hips already against something (a chair
 * pushed under a counter), is not used.
 */
const MIN_STAND_ROOM = 0.1;
/** Where a walker stands to sit on a chair pulled out from a table: this far (m) in front of its front edge. */
const PULLED_OUT_GAP = 0.05;
/**
 * Where a pushed-in chair's way in is tested to (#904): this far (m) in
 * front of a point `HIP_FORWARD` of the depth forward of its centre. A
 * chair whose way in to there crosses only the table it faces is tucked in
 * at it, a place to eat; one with a way in is a seat like any other. The
 * walker then stands at its own stand point (`standRoom`), not here.
 */
const TUCK_PROBE = 0.24;
/** On a bed the hips sit this far in from the foot end. */
const BED_EDGE = 0.25;
/** A bed this wide (m) or wider sleeps two. */
export const DOUBLE_BED_WIDTH = 1.35;
/**
 * Chairs that stand pushed in at a desk or a table: when their front isn't
 * free floor, the walker comes in from the side, or else from behind (#904).
 */
const PULLED_IN_TYPES: ReadonlySet<string> = new Set([
  'chair', 'dining-chair',
  // Catalogue II (#1031): the desk chair, and a short dining bench (one slot).
  'office-chair', 'dining-bench',
]);
/**
 * Catalogue II (#1031): backless benches pulled in at a table with a slot
 * per sitter. When a slot's front isn't free floor, the walker steps over
 * from behind, or comes in from the open end for an end slot.
 */
const PULLED_IN_BENCH_TYPES: ReadonlySet<string> = new Set(['dining-bench']);
/** Chairs a meal is eaten in, pulled up to one of `MEAL_TABLE_TYPES` (#904). */
export const MEAL_SEAT_TYPES: ReadonlySet<string> = new Set([
  'chair', 'dining-chair',
  // Catalogue II (#1031)
  'dining-bench',
]);
/** Tables a meal is eaten at (#904). */
const MEAL_TABLE_TYPES: ReadonlySet<string> = new Set([
  'dining-table', 'table',
  // Catalogue II (#1031)
  'round-dining-table', 'farmhouse-table', 'bistro-table',
]);
/** Tops a sitter rests the arms on (#1194): the meal tables, and desks. */
const WORK_TOP_TYPES: ReadonlySet<string> = new Set([...MEAL_TABLE_TYPES, 'desk', 'vanity-table']);
/** A chair is at a table when the point this far in front of its hips (m) is over the table top. */
const MEAL_REACH = 0.6;
/** The walk from a side or rear approach to the feet keeps this clear of everything else (m). */
const PULL_OUT_CLEARANCE = 0.1;
/** Points tested along that walk, this far apart (m): under half the thinnest partition. */
const PULL_OUT_STEP = 0.04;
/** #1203: chairs sat down on from the side with the table clips: no arms to come over. */
const TABLE_SIDE_TYPES: ReadonlySet<string> = new Set(['chair', 'dining-chair']);
/**
 * #1203: the table clips walk the hips along the seat's line, standing, past
 * the table's edge: this far (m) from it at least, so the belly clears the
 * top, and from anything else but the chair.
 */
const TABLE_PASS_CLEARANCE = 0.15;
/** #1203: at most this far (m) back from a table side stand point to the free floor it is walked to from. */
const TABLE_WAY_BACK = 0.8;
/** #1203: getting up, while the hips are still about the seat's height, this far (m) from the table is enough. */
const TABLE_RISE_CLEARANCE = 0.05;

/** What a pushed-in chair's way in is tested against: the storey's nav (lib/npc-path). */
export interface SeatGround {
  /** Whether a walker can stand on a point. */
  isFree(x: number, z: number): boolean;
  /** Everything a walker can't pass through: furniture and partitions (`NpcNav.colliders`). */
  blockers: readonly WalkCollider[];
  /**
   * Whether a point is inside the house's outer walls, which are not among
   * the `blockers`: a seat indoors keeps its stand point `STAND_CLEARANCE`
   * inside them. Absent: no walls to keep clear of.
   */
  inShell?: (x: number, z: number) => boolean;
}

export function isNpcSeat(item: Pick<FurnitureItem, 'type' | 'sofaShape'>): boolean {
  if (!NPC_SEAT_TYPES.has(item.type)) return false;
  // Corner sofas have no single front to sit facing.
  return item.type !== 'sofa' || (item.sofaShape ?? 'standard') === 'standard';
}

/**
 * Every seat slot on the floor. With the `ground` (the storey's nav), a
 * chair whose front is blocked, pushed in at a desk or a table, is
 * approached from whichever side is free, or else from behind (#904), but
 * only when the straight walk from there to where the feet go crosses
 * nothing but the chair itself, partitions included (tested to
 * `TUCK_PROBE`). A chair tucked under a table it faces, as the Dining set
 * and the Kitchen template lay them out, is still a place to eat: tested
 * again with that one table left out, it gets its side or rear way in and
 * `mealOnly`. Any other blocked chair keeps its blocked front, and the
 * walkers pass it over. Where the feet go to sit is the stand point:
 * `SIT_FEET_FORWARD` in front of the hips, or less where a table, a desk or
 * an outer wall is in front (`standRoom`); the walker is drawn in as it
 * sits. With under `MIN_STAND_ROOM` a chair at a table is pulled out (the
 * stand point just clear of its seat); a seat with no room at all, but a
 * bed, is left out.
 */
export function findNpcSeats(items: readonly FurnitureItem[], ground?: SeatGround): NpcSeat[] {
  return seatSlots(items, ground);
}

/**
 * #1216: the seats the live walkers may take: `findNpcSeats` less the
 * places the placed people sitting on them have (lib/person-seat). A
 * seat's place with a placed sitter is gone and the seat sits that many
 * fewer; a bed loses the sleeping place on the sitter's half (the nearest
 * one, whether the walkers get in at the foot or from a side) and sleeps
 * one party fewer, none once it is full. Only the walkers: what a house
 * offers (`householdLacks`, the career) still counts the seat, a figure on
 * the only bed being no reason "nobody can sleep". `findNpcSeats` itself
 * when nobody sits.
 */
export function freeNpcSeats(items: readonly FurnitureItem[], ground?: SeatGround): NpcSeat[] {
  return withoutPlacedSitters(seatSlots(items, ground), items);
}

function withoutPlacedSitters(seats: NpcSeat[], items: readonly FurnitureItem[]): NpcSeat[] {
  let sitters: Map<string, FurnitureItem[]> | null = null;
  for (const item of items) {
    if (item.type !== 'person' || item.sitsOn === undefined) continue;
    sitters ??= new Map();
    const on = sitters.get(item.sitsOn);
    if (on) on.push(item);
    else sitters.set(item.sitsOn, [item]);
  }
  if (!sitters) return seats;
  const taken = sitters;
  const gone = new Set<NpcSeat>();
  for (const [seatId, on] of taken) {
    const mine = seats.filter((seat) => seat.itemId === seatId);
    if (mine.length === 0) continue;
    if (!isBedType(mine[0]!.itemType)) {
      const places = new Set(on.map((person) => person.seatPlace ?? 0));
      for (const seat of mine) if (places.has(seatSlotIndex(seat))) gone.add(seat);
      continue;
    }
    // A bed's side seats share the foot's slot numbers, so the half is found by where the sitter is.
    for (const person of on) {
      if (!person.position) continue;
      let nearest: NpcSeat | null = null;
      let best = Number.POSITIVE_INFINITY;
      for (const seat of mine) {
        if (gone.has(seat)) continue;
        const gap = Math.hypot(seat.x - person.position.x, seat.z - person.position.z);
        if (gap < best) {
          best = gap;
          nearest = seat;
        }
      }
      if (nearest) gone.add(nearest);
    }
  }
  return seats.flatMap((seat) => {
    if (gone.has(seat)) return [];
    const on = taken.get(seat.itemId);
    if (!on) return [seat];
    const left = seat.places - on.length;
    return left > 0 ? [{ ...seat, places: left }] : [];
  });
}

/** A seat's slot index on its item, from its key (`<item id>:<slot>`). */
export function seatSlotIndex(seat: Pick<NpcSeat, 'key'>): number {
  return Number(seat.key.slice(seat.key.lastIndexOf(':') + 1));
}

/**
 * #1216: the places on one seat a placed person can sit at, in slot order:
 * the walkers' slots without a storey's nav (the end of a bed, never its
 * side; no way in to test), so where a place is depends only on the seat.
 */
export function seatPlacesOf(seat: FurnitureItem): NpcSeat[] {
  return seatSlots([seat]);
}

function seatSlots(items: readonly FurnitureItem[], ground?: SeatGround): NpcSeat[] {
  const seats: NpcSeat[] = [];
  for (const item of items) {
    if (!item.position || !isNpcSeat(item)) continue;
    const rotation = item.rotation ?? 0;
    // Local +z (forward) and +x (along the width) in world space.
    const fx = Math.sin(rotation);
    const fz = Math.cos(rotation);
    const wx = Math.cos(rotation);
    const wz = -Math.sin(rotation);
    const slots = Object.hasOwn(SEAT_SLOTS, item.type) ? SEAT_SLOTS[item.type]! : Math.max(1, Math.floor(item.width / SLOT_WIDTH));
    const seatHeight = seatSurfaceHeight(item) ?? item.height;
    const places = isBedType(item.type) ? bedPlaces(item) : slots;
    // #1206: a bed whose foot is blocked is got into from the side.
    const fromSide = ground && isBedType(item.type) && !LENGTHWISE_BEDS.has(item.type) ? bedSideSeats(item, ground, slots, places, seatHeight) : null;
    if (fromSide) {
      seats.push(...fromSide);
      continue;
    }
    for (let slot = 0; slot < slots; slot++) {
      const along = (slot + 0.5) * (item.width / slots) - item.width / 2;
      const cx = item.position.x + wx * along;
      const cz = item.position.z + wz * along;
      const back = backrestFace(item);
      const front = solidSeatFront(item);
      const forward = isBedType(item.type)
        ? Math.max(0, item.depth / 2 - BED_EDGE)
        : back !== null
          ? // Against the backrest, but near enough a solid front for the shins to clear it.
            Math.min(Math.max(back + HIPS_FROM_BACKREST, front !== null ? front - SEAT_FRONT_REACH : -Infinity), item.depth / 2)
          : item.depth * HIP_FORWARD;
      const room = ground ? standRoom(ground, item, cx + fx * forward, cz + fz * forward, fx, fz) : SIT_FEET_FORWARD;
      const approach = item.depth / 2 + APPROACH_GAP;
      let approachX = cx + fx * approach;
      let approachZ = cz + fz * approach;
      let mealOnly = false;
      const benchSlot = slots > 1 && PULLED_IN_BENCH_TYPES.has(item.type);
      if (ground && (slots === 1 || benchSlot) && PULLED_IN_TYPES.has(item.type) && !ground.isFree(approachX, approachZ)) {
        const side = item.width / 2 + APPROACH_GAP;
        const probe = item.depth * HIP_FORWARD + TUCK_PROBE;
        const feetX = cx + fx * probe;
        const feetZ = cz + fz * probe;
        // Right, left, then behind: the first a walker can stand on and walk in from.
        const candidates = benchSlot
          ? benchWaysIn(item, slot, slots, { cx, cz, fx, fz, wx, wz, approach, side })
          : [cx + wx * side, cz + wz * side, cx - wx * side, cz - wz * side, cx - fx * approach, cz - fz * approach];
        const wayIn = (table: FurnitureItem | null): boolean => {
          for (let i = 0; i < candidates.length; i += 2) {
            const x = candidates[i]!;
            const z = candidates[i + 1]!;
            if (!ground.isFree(x, z) || !wayInClear(ground.blockers, item, x, z, feetX, feetZ, table)) continue;
            approachX = x;
            approachZ = z;
            return true;
          }
          return false;
        };
        // No way in: tucked in at the table it faces, it is tested again with
        // that table left out, and is a place to eat only (#904).
        if (!wayIn(null) && MEAL_SEAT_TYPES.has(item.type)) {
          const table = tableInFront(items, { x: cx + fx * forward, z: cz + fz * forward, rotation });
          mealOnly = table !== null && wayIn(table);
        }
      }
      // Little room in front: a chair at a table is pulled out (the walker
      // stands clear of the seat); a bed is got onto from the side; anything
      // else keeps what room it has, and with none at all is not used.
      let stand = room;
      if (room < MIN_STAND_ROOM && !isBedType(item.type)) {
        const atTable = mealOnly || (MEAL_SEAT_TYPES.has(item.type) && tableInFront(items, { x: cx + fx * forward, z: cz + fz * forward, rotation }) !== null);
        if (atTable) stand = Math.min(SIT_FEET_FORWARD, item.depth / 2 - forward + PULLED_OUT_GAP);
        else if (room <= 0) continue;
      }
      seats.push({
        key: `${item.id}:${slot}`,
        itemId: item.id,
        itemType: item.type,
        x: cx + fx * forward,
        z: cz + fz * forward,
        rotation,
        seatHeight,
        ...(seatSink(item) > 0 ? { sink: seatSink(item) } : {}),
        ...(stand < SIT_FEET_FORWARD ? { standRoom: stand } : {}),
        approachX,
        approachZ,
        places,
        ...(mealOnly ? { mealOnly: true as const } : {}),
        ...(!isBedType(item.type) && topInFront(items, { x: cx + fx * forward, z: cz + fz * forward, rotation }) ? { atTop: true as const } : {}),
        ...(ground && slots === 1 && (mealOnly || stand < SIT_FEET_FORWARD) ? tableSideWay(items, ground, item, cx + fx * forward, cz + fz * forward) : {}),
      });
    }
  }
  return seats;
}

/**
 * Along a bed's length (m, from its middle toward the foot), where a sleeper
 * getting in from the side sits (#1206): one in the middle, or nearer the
 * foot when a bedside table is in the way; two on one side a slot's width
 * apart.
 */
const BED_SIDE_ONE = [0, 0.3, 0.5] as const;
const BED_SIDE_TWO = [-SLOT_WIDTH / 2, SLOT_WIDTH / 2] as const;

/**
 * #1206: a bed with no full room at its foot (a blanket box, a wall, a
 * partition) is got into from the side: the walker stands beside it and
 * sits on its edge, facing out, the hips `BED_EDGE` in. A double bed puts
 * its two sleepers one on each side, each on its own half; with only one
 * side free, both on that side, a slot apart along it. A side counts when
 * the stand point has its full room (`SIT_FEET_FORWARD`) and the approach
 * is free floor. Null when the foot has its room (the walker sits on the
 * end, as before) or no side does better.
 */
function bedSideSeats(item: FurnitureItem, ground: SeatGround, slots: number, places: number, seatHeight: number): NpcSeat[] | null {
  const rotation = item.rotation ?? 0;
  const fx = Math.sin(rotation);
  const fz = Math.cos(rotation);
  const wx = Math.cos(rotation);
  const wz = -Math.sin(rotation);
  const at = item.position!;
  const footBlocked = Array.from({ length: slots }, (_, slot) => (slot + 0.5) * (item.width / slots) - item.width / 2).some((along) => {
    const cx = at.x + wx * along;
    const cz = at.z + wz * along;
    const forward = Math.max(0, item.depth / 2 - BED_EDGE);
    const approach = item.depth / 2 + APPROACH_GAP;
    return !ground.isFree(cx + fx * approach, cz + fz * approach) || standRoom(ground, item, cx + fx * forward, cz + fz * forward, fx, fz) < SIT_FEET_FORWARD;
  });
  if (!footBlocked) return null;
  const sink = seatSink(item);
  /** The seat on side `side` (+1 local +x, -1 local -x), `length` toward the foot; null when it has no room. */
  const sideSeat = (side: 1 | -1, length: number): Omit<NpcSeat, 'key'> | null => {
    const ox = wx * side;
    const oz = wz * side;
    const inset = item.width / 2 - BED_EDGE;
    const x = at.x + ox * inset + fx * length;
    const z = at.z + oz * inset + fz * length;
    const approachX = x + ox * (BED_EDGE + APPROACH_GAP);
    const approachZ = z + oz * (BED_EDGE + APPROACH_GAP);
    if (!ground.isFree(approachX, approachZ) || standRoom(ground, item, x, z, ox, oz) < SIT_FEET_FORWARD) return null;
    return {
      itemId: item.id,
      itemType: item.type,
      x,
      z,
      // Facing out of the side: a quarter turn from the bed's own facing.
      rotation: rotation + (side * Math.PI) / 2,
      seatHeight,
      ...(sink > 0 ? { sink } : {}),
      approachX,
      approachZ,
      places,
    };
  };
  const firstFit = (side: 1 | -1, lengths: readonly number[]) => {
    for (const length of lengths) {
      // The hips stay a bed's edge in from the foot.
      if (length > item.depth / 2 - BED_EDGE) continue;
      const found = sideSeat(side, length);
      if (found) return found;
    }
    return null;
  };
  const found: Array<Omit<NpcSeat, 'key'>> = [];
  const right = firstFit(1, BED_SIDE_ONE);
  const left = firstFit(-1, BED_SIDE_ONE);
  if (places < 2 || slots < 2) {
    const one = right ?? left;
    if (one) found.push(one);
  } else if (right && left) {
    // Slot 0 is the local -x half, slot 1 the +x half: each sleeper on its own.
    found.push(left, right);
  } else {
    const side = right ? 1 : left ? -1 : 0;
    if (side !== 0) for (const length of BED_SIDE_TWO) {
      const seat = sideSeat(side, length);
      if (seat) found.push(seat);
    }
  }
  if (found.length === 0) return null;
  return found.map((seat, slot) => ({ key: `${item.id}:${slot}`, ...seat }));
}

/**
 * How far in front of the hips at (x, z), facing (fx, fz), a standing
 * walker keeps `STAND_CLEARANCE` from every blocker but the seat itself,
 * and from the outer walls when the hips are indoors: up to
 * `SIT_FEET_FORWARD`, less at a table, a desk or a wall.
 */
function standRoom(ground: SeatGround, seat: FurnitureItem, x: number, z: number, fx: number, fz: number): number {
  const { blockers, inShell } = ground;
  const walled = inShell !== undefined && inShell(x, z);
  let room = 0;
  for (let t = 0; t <= SIT_FEET_FORWARD + 1e-9; t += STAND_STEP) {
    const px = x + fx * t;
    const pz = z + fz * t;
    if (walled && !inShell(px + fx * STAND_CLEARANCE, pz + fz * STAND_CLEARANCE)) return room;
    const blocked = blockers.some((box) => {
      if (isOwnBox(box, seat)) return false;
      const dx = px - box.cx;
      const dz = pz - box.cz;
      return Math.abs(dx * box.ax + dz * box.az) < box.hw + STAND_CLEARANCE && Math.abs(dx * box.bx + dz * box.bz) < box.hd + STAND_CLEARANCE;
    });
    if (blocked) return room;
    room = t;
  }
  return SIT_FEET_FORWARD;
}

/**
 * #1203: the side way to a chair at a table, for the table clips. In: every
 * walker's stand point (both skeletons, shortest and tallest) to the
 * sitter's right in the house, and the hips' way from there to the seat
 * (out by the clip's swing toward the table) `TABLE_PASS_CLEARANCE` clear
 * of all but the chair, with free floor straight behind the stand point to
 * walk in from (the stand point itself, beside the table, is too near it
 * for the walkers' paths). Out, the same to its left: the hips rise
 * clear of the seat, reach toward the table, and come back a little where
 * it stands up. Nothing when the chair is no armless one at a meal table,
 * or its right is taken.
 */
function tableSideWay(items: readonly FurnitureItem[], ground: SeatGround, chair: FurnitureItem, x: number, z: number): Pick<NpcSeat, 'tableIn' | 'tableOut'> {
  if (!TABLE_SIDE_TYPES.has(chair.type)) return {};
  const rotation = chair.rotation ?? 0;
  if (tableInFront(items, { x, z, rotation }) === null) return {};
  const fx = Math.sin(rotation);
  const fz = Math.cos(rotation);
  // The sitter's left (its right is the other way).
  const lx = Math.cos(rotation);
  const lz = -Math.sin(rotation);
  type Point = [number, number];
  const spot = (left: number, forward: number): Point => [x + lx * left + fx * forward, z + lz * left + fz * forward];
  const inHouse = (to: Point) => ground.inShell?.(to[0], to[1]) ?? true;
  /** The hips' way, point to point, clear of all but the chair. */
  const clearWay = (points: readonly Point[], clearance: number) =>
    points.every(inHouse) && points.slice(1).every((to, i) => wayInClear(ground.blockers, chair, points[i]![0], points[i]![1], to[0], to[1], null, clearance));
  /** Free floor straight back from `from`, away from the table, with a clear walk between. */
  const backFrom = (from: Point): { x: number; z: number } | null => {
    for (let back = 0; back <= TABLE_WAY_BACK; back += PULL_OUT_STEP) {
      const bx = from[0] - fx * back;
      const bz = from[1] - fz * back;
      if (ground.isFree(bx, bz)) return wayInClear(ground.blockers, chair, bx, bz, from[0], from[1], null, TABLE_PASS_CLEARANCE) ? { x: bx, z: bz } : null;
    }
    return null;
  };
  const hips: Point = [x, z];
  /** Free floor to walk to or from, when `way` holds for every walker: the middle one's. */
  const ways = (way: (measures: PersonMeasures, scale: number) => boolean, at: (measures: PersonMeasures) => Point) => {
    for (const skeleton of SKELETONS) {
      for (const scale of [SHORTEST, TALLEST]) if (!way(PERSON_MEASURES[skeleton], scale)) return null;
    }
    return backFrom(at(PERSON_MEASURES.female));
  };
  const inAt = (m: PersonMeasures, scale = 1) => spot(-m.tableInRight * scale, m.tableInForward * scale);
  const outAt = (m: PersonMeasures, scale = 1) => spot(m.tableOutLeft * scale, m.tableOutForward * scale);
  const wayIn = ways(
    (m, scale) => clearWay([inAt(m, scale), spot(-m.tableInRight * scale * 0.9, m.tableInSwing * scale), hips], TABLE_PASS_CLEARANCE) && Boolean(backFrom(inAt(m, scale))),
    (m) => inAt(m)
  );
  if (!wayIn) return {};
  // Out of the seat (still low, under the top's height) the hips need only miss the table; standing, the thighs clear it.
  const risen = (m: PersonMeasures, scale: number) => spot(m.tableOutLeft * scale * 0.4, 0.1 * scale);
  const wayOut = ways(
    (m, scale) =>
      clearWay([hips, risen(m, scale)], TABLE_RISE_CLEARANCE) &&
      clearWay([risen(m, scale), spot(m.tableOutLeft * scale, m.tableOutReach * scale), outAt(m, scale)], TABLE_PASS_CLEARANCE) &&
      Boolean(backFrom(outAt(m, scale))),
    (m) => outAt(m)
  );
  return { tableIn: wayIn, ...(wayOut ? { tableOut: wayOut } : {}) };
}

/**
 * A bench slot's ways in, as x, z pairs (#1031): from behind it, then for
 * an end slot from that open end, level with the slot.
 */
function benchWaysIn(
  item: FurnitureItem,
  slot: number,
  slots: number,
  at: { cx: number; cz: number; fx: number; fz: number; wx: number; wz: number; approach: number; side: number }
): number[] {
  const { cx, cz, fx, fz, wx, wz, approach, side } = at;
  const x0 = item.position!.x;
  const z0 = item.position!.z;
  const ways = [cx - fx * approach, cz - fz * approach];
  if (slot === 0) ways.push(x0 - wx * side, z0 - wz * side);
  if (slot === slots - 1) ways.push(x0 + wx * side, z0 + wz * side);
  return ways;
}

/**
 * Whether the straight walk from (x0, z0) to the feet at (x1, z1) keeps
 * `PULL_OUT_CLEARANCE` from every blocker but the chair's own box: the
 * feet must not end under a table, nor the walk cut a corner of it or pass
 * through a partition. `table`, when given, is left out too: the one the
 * chair is tucked under, for a meal.
 */
function wayInClear(
  blockers: readonly WalkCollider[],
  chair: FurnitureItem,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  table: FurnitureItem | null = null,
  clearance = PULL_OUT_CLEARANCE
): boolean {
  const length = Math.hypot(x1 - x0, z1 - z0);
  const steps = Math.max(1, Math.ceil(length / PULL_OUT_STEP));
  for (const box of blockers) {
    if (isOwnBox(box, chair) || (table !== null && isOwnBox(box, table))) continue;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const dx = x0 + (x1 - x0) * t - box.cx;
      const dz = z0 + (z1 - z0) * t - box.cz;
      if (Math.abs(dx * box.ax + dz * box.az) < box.hw + clearance && Math.abs(dx * box.bx + dz * box.bz) < box.hd + clearance) {
        return false;
      }
    }
  }
  return true;
}

/** An item's own collider: the box at its centre, its size. */
function isOwnBox(box: WalkCollider, item: FurnitureItem): boolean {
  const at = item.position!;
  return (
    !box.wall &&
    Math.abs(box.cx - at.x) < 1e-6 &&
    Math.abs(box.cz - at.z) < 1e-6 &&
    Math.abs(box.hw - item.width / 2) < 1e-6 &&
    Math.abs(box.hd - item.depth / 2) < 1e-6
  );
}

/**
 * The table a sitter at (x, z) facing `rotation` eats at, its top within
 * `MEAL_REACH` of the hips (#904); null for none.
 */
export function tableInFront(items: readonly FurnitureItem[], sitter: { x: number; z: number; rotation: number }): FurnitureItem | null {
  return topOfTypeInFront(items, sitter, MEAL_TABLE_TYPES);
}

/** A table or a desk top within `MEAL_REACH` in front of a sitter at (x, z) facing `rotation` (#1194); null for none. */
export function topInFront(items: readonly FurnitureItem[], sitter: { x: number; z: number; rotation: number }): FurnitureItem | null {
  return topOfTypeInFront(items, sitter, WORK_TOP_TYPES);
}

function topOfTypeInFront(
  items: readonly FurnitureItem[],
  sitter: { x: number; z: number; rotation: number },
  types: ReadonlySet<string>
): FurnitureItem | null {
  const px = sitter.x + Math.sin(sitter.rotation) * MEAL_REACH;
  const pz = sitter.z + Math.cos(sitter.rotation) * MEAL_REACH;
  for (const item of items) {
    if (!item.position || !types.has(item.type)) continue;
    // The reach point in the table's own frame.
    const rotation = item.rotation ?? 0;
    const dx = px - item.position.x;
    const dz = pz - item.position.z;
    const along = dx * Math.cos(rotation) - dz * Math.sin(rotation);
    const across = dx * Math.sin(rotation) + dz * Math.cos(rotation);
    if (Math.abs(along) <= item.width / 2 && Math.abs(across) <= item.depth / 2) return item;
  }
  return null;
}
