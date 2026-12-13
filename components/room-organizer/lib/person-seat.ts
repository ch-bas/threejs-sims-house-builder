/**
 * A placed person sitting on a seat (#1216). A person dropped on a chair, a
 * sofa, an armchair, a bench, a bed or any seat the walkers use
 * (`isNpcSeat`) sits on it: it carries `sitsOn` (the seat's id),
 * `seatPlace` (which of the seat's places, `seatPlacesOf`, absent the
 * first) and maybe `seatPose`; its position is that place's hips and its
 * rotation the seat's facing, so the 2D plan and every export draw it on
 * the seat with no more work. Its height over the floor is never stored:
 * the builder reads the seat's surface, backrest and sink through
 * `personSeatPose`, the walkers' own rules (lib/npc-seats, lib/seat-surface,
 * lib/person-measures), so a placed sitter sits as a walker does.
 *
 * The reducer owns the rules (`settleSeats`), in the same step as the edit
 * (one undo entry): a person dropped over a free place sits on it; a moved,
 * turned or resized seat, a removed one, or one that lost the place (a
 * corner sofa) stands its sitter up where it was; a person moved off its
 * seat stands where it is put. A lock pins a person to its seat, not to the
 * room, as it pins a vase to its table (lib/stacking).
 */

import { collisionReason, type CollisionContext } from './geometry';
import { SEAT_SHARE_GAP } from './npc-bodies';
import { isBedType, isNpcSeat, seatPlacesOf, seatSlotIndex, topInFront, type NpcSeat } from './npc-seats';
import { SIT_FEET_FORWARD } from './person-measures';
import type { FurnitureItem, SeatPose, Vec2 } from './types';

/** The ways a placed person sits, in the picker's order. */
export const SEAT_POSES: readonly SeatPose[] = ['sitting', 'texting'];

const SEAT_POSE_SET: ReadonlySet<string> = new Set(SEAT_POSES);

export function isSeatPose(value: unknown): value is SeatPose {
  return typeof value === 'string' && SEAT_POSE_SET.has(value);
}

/** One place on a seat: where the hips go and which way the sitter faces. */
export interface SeatPlace {
  index: number;
  x: number;
  z: number;
  rotation: number;
  /** The sitting surface above the seat's base (m). */
  seatHeight: number;
  /** How far a sitter sinks into its cushions (m), 0 on a hard seat. */
  sink: number;
}

function placeOf(seat: NpcSeat): SeatPlace {
  return { index: seatSlotIndex(seat), x: seat.x, z: seat.z, rotation: normalised(seat.rotation), seatHeight: seat.seatHeight, sink: seat.sink ?? 0 };
}

/** The places a person can sit at on the item, in slot order; none for anything that is no seat. */
export function seatPlaces(seat: FurnitureItem): SeatPlace[] {
  if (!seat.position || !isNpcSeat(seat)) return [];
  return seatPlacesOf(seat).map(placeOf);
}

/** Whether the item is a person sitting on something (it may still need settling). */
export function isSeated(item: Pick<FurnitureItem, 'type' | 'sitsOn'>): boolean {
  return item.type === 'person' && item.sitsOn !== undefined;
}

/** The seat a person sits on among `items` (its storey's) and its place there, or null: standing, the seat gone, or the place gone. */
export function seatOf(person: FurnitureItem, items: readonly FurnitureItem[]): { seat: FurnitureItem; place: SeatPlace } | null {
  if (!isSeated(person) || person.sitsOn === person.id) return null;
  const seat = items.find((item) => item.id === person.sitsOn);
  if (!seat) return null;
  const place = seatPlaces(seat).find((candidate) => candidate.index === (person.seatPlace ?? 0));
  return place ? { seat, place } : null;
}

/** What the person's builder needs to sit it (#1216): part of its build key. */
export interface PersonSeatPose {
  /** The seat's sitting surface above its base (m). */
  seatHeight: number;
  /** How far the sitter sinks into the cushions (m). */
  sink: number;
  /** A table or a desk top in front: the arms rest on it, as a walker's do. */
  atTop: boolean;
  pose: SeatPose;
}

/** A seated head's height above the seat's top, as a share of the person's standing height (the builder's `SEATED_TOP` less the clip's seat). */
const SEATED_HEAD = 0.51;

/**
 * The band (m above the floor) a person stands or sits in: floor to head,
 * seated on its seat's top when `seat` is given. The selection outline
 * wraps this, not the standing 1.75 m (#1216).
 */
export function personBand(height: number, seat: Pick<PersonSeatPose, 'seatHeight' | 'sink'> | null): { bottom: number; top: number } {
  return { bottom: 0, top: seat ? Math.min(height, seat.seatHeight - seat.sink + height * SEATED_HEAD) : height };
}

/** How a placed person sits, or null when it stands. */
export function personSeatPose(person: FurnitureItem, items: readonly FurnitureItem[]): PersonSeatPose | null {
  const found = seatOf(person, items);
  if (!found || !person.position) return null;
  const { seat, place } = found;
  const atTop = !isBedType(seat.type) && topInFront(items, { x: person.position.x, z: person.position.z, rotation: person.rotation ?? place.rotation }) !== null;
  return { seatHeight: place.seatHeight, sink: place.sink, atTop, pose: isSeatPose(person.seatPose) ? person.seatPose : 'sitting' };
}

/** Whether `at` is over the seat's footprint (its own rotated box). */
function overSeat(seat: FurnitureItem, at: Vec2): boolean {
  if (!seat.position) return false;
  const rotation = seat.rotation ?? 0;
  const dx = at.x - seat.position.x;
  const dz = at.z - seat.position.z;
  const along = dx * Math.cos(rotation) - dz * Math.sin(rotation);
  const across = dx * Math.sin(rotation) + dz * Math.cos(rotation);
  return Math.abs(along) <= seat.width / 2 + 1e-9 && Math.abs(across) <= seat.depth / 2 + 1e-9;
}

/** The places taken on each seat: seat id to place indices. */
export type TakenPlaces = Map<string, Set<number>>;

function take(taken: TakenPlaces, seatId: string, index: number): void {
  let places = taken.get(seatId);
  if (!places) taken.set(seatId, (places = new Set()));
  places.add(index);
}

/**
 * The free seat place nearest `at` among the seats `at` is over, or null:
 * a person dropped there sits on it. Of several seats under the point (a
 * chair half over a bench), the one whose place is nearest.
 */
export function seatUnder(person: Pick<FurnitureItem, 'id'>, at: Vec2, items: readonly FurnitureItem[], taken: TakenPlaces = new Map()): { seat: FurnitureItem; place: SeatPlace } | null {
  let best: { seat: FurnitureItem; place: SeatPlace; distance: number } | null = null;
  for (const seat of items) {
    if (seat.id === person.id || !seat.position || !isNpcSeat(seat) || !overSeat(seat, at)) continue;
    const used = taken.get(seat.id);
    for (const place of seatPlaces(seat)) {
      if (used?.has(place.index)) continue;
      const distance = Math.hypot(place.x - at.x, place.z - at.z);
      if (!best || distance < best.distance) best = { seat, place, distance };
    }
  }
  return best && { seat: best.seat, place: best.place };
}

/** The person sitting at the place: its hips there, facing out of the seat; its seat pose kept. */
export function withSeat<T extends FurnitureItem>(person: T, seat: Pick<FurnitureItem, 'id'>, place: SeatPlace): T {
  const { sitsOn: _on, seatPlace: _place, ...rest } = person;
  const next = { ...rest, sitsOn: seat.id, position: { x: place.x, z: place.z }, rotation: place.rotation } as T;
  if (place.index !== 0) next.seatPlace = place.index;
  return next;
}

/** The person without its seat fields, where it is: standing. Itself when it has none. */
export function withoutSeat<T extends FurnitureItem>(person: T): T {
  if (person.sitsOn === undefined && person.seatPlace === undefined && person.seatPose === undefined) return person;
  const { sitsOn: _on, seatPlace: _place, seatPose: _pose, ...rest } = person;
  return rest as T;
}

/** What standing up answers to: the building and the storey, for `collisionReason`. */
export interface SeatRoom {
  width: number;
  depth: number;
  context?: CollisionContext;
}

/** How far to the side or behind (m) a sitter with no room in front stands up, at least. */
const STAND_ASIDE = 0.5;
/** A sitter stands up this far (m) clear of its seat's edge. */
const STAND_GAP = 0.05;
/** With none of the near spots clear, a sitter stands up on the first clear spot of these rings around its hips (m). */
const STAND_RINGS = [0.75, 1, 1.25, 1.5] as const;
/** Spots per ring. */
const STAND_RING_STEPS = 12;

/**
 * The person stood up from its seat where it was (#1216): where its hips
 * were when that spot is clear (the seat moved away or went), else where
 * its feet were, in front of the seat (at least clear of its front edge),
 * as a walker gets up; else beside or behind the seat; else the nearest
 * clear spot on rings around it (`STAND_RINGS`); and when nothing is clear,
 * where its hips were. `items` are the storey's after the edit, the
 * person among them; `seat` the seat as it was sat on, `facing` the way the
 * sitter faced.
 */
export function standUp<T extends FurnitureItem>(person: T, items: readonly FurnitureItem[], room: SeatRoom, options: { facing?: number; seat?: FurnitureItem | undefined } = {}): T {
  const standing = withoutSeat(person);
  const at = person.position;
  if (!at) return standing;
  const facing = options.facing ?? person.rotation ?? 0;
  const fx = Math.sin(facing);
  const fz = Math.cos(facing);
  const sx = Math.cos(facing);
  const sz = -Math.sin(facing);
  const seat = options.seat;
  // From the hips to the seat's front edge, along the way the sitter faces, and half a standing body.
  const toFront = seat?.position ? seat.depth / 2 - ((at.x - seat.position.x) * fx + (at.z - seat.position.z) * fz) : 0;
  const forward = Math.max(SIT_FEET_FORWARD, toFront + person.depth / 2 + STAND_GAP);
  const aside = Math.max(STAND_ASIDE, (seat?.width ?? 0) / 2 + person.width / 2 + STAND_GAP);
  const spots: Vec2[] = [
    at,
    { x: at.x + fx * forward, z: at.z + fz * forward },
    { x: at.x + sx * aside, z: at.z + sz * aside },
    { x: at.x - sx * aside, z: at.z - sz * aside },
    { x: at.x - fx * STAND_ASIDE, z: at.z - fz * STAND_ASIDE },
  ];
  // Then rings around the hips, nearest first, from the way it faced round both ways.
  for (const radius of STAND_RINGS) {
    for (let step = 0; step < STAND_RING_STEPS; step++) {
      const turn = (Math.ceil(step / 2) * (step % 2 === 0 ? -1 : 1) * 2 * Math.PI) / STAND_RING_STEPS;
      spots.push({ x: at.x + Math.sin(facing + turn) * radius, z: at.z + Math.cos(facing + turn) * radius });
    }
  }
  const others = items.filter((item) => item.id !== person.id);
  for (const spot of spots) {
    const candidate = { ...standing, position: spot };
    if (collisionReason(candidate, [...others, candidate], room.width, room.depth, room.context) === null) {
      return spot === at ? standing : candidate;
    }
  }
  return standing;
}

/** The seat's fields that decide where its places are: any change to one stands its sitters up. */
function seatMoved(a: FurnitureItem, b: FurnitureItem): boolean {
  return (
    a.position?.x !== b.position?.x ||
    a.position?.z !== b.position?.z ||
    (a.rotation ?? 0) !== (b.rotation ?? 0) ||
    a.width !== b.width ||
    a.depth !== b.depth ||
    a.height !== b.height ||
    a.type !== b.type ||
    (a.sofaShape ?? 'standard') !== (b.sofaShape ?? 'standard')
  );
}

function samePlace(a: Vec2 | undefined, b: Vec2 | undefined): boolean {
  return a?.x === b?.x && a?.z === b?.z;
}

/** Same content, field by field (a position by value). */
function sameItem(a: FurnitureItem, b: FurnitureItem): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof FurnitureItem>;
  for (const key of keys) {
    if (key === 'position' ? !samePlace(a.position, b.position) : a[key] !== b[key]) return false;
  }
  return true;
}

function normalised(rotation: number): number {
  const turn = Math.PI * 2;
  const r = ((rotation % turn) + turn) % turn;
  return r >= turn - 1e-12 ? 0 : r;
}

/**
 * One storey's items after an edit, with every placed sitter settled
 * (#1216). `before` is the storey's items before it (undefined for a storey
 * the edit made: every person on it is new).
 *
 * - A seated person left alone whose seat is still there, unmoved, with its
 *   place, keeps sitting.
 * - One whose seat moved, turned, was resized, changed type or shape, or
 *   went, stands up where it was (`standUp`).
 * - One turned in place stands up, facing the new way.
 * - A person new to the storey (placed, pasted, duplicated, copied with a
 *   room) or moved sits at the nearest free place of a seat it is over,
 *   else stands where it is: a copy of a sitter lands beside it standing,
 *   unless that is over a free place.
 * - Two sitters never share a place: the one already there keeps it.
 *
 * A settled person whose content is what it was before the edit is that
 * same object, so an edit undone by the settling (a sitter nudged and
 * snapped back) changes nothing. Returns `after` itself when nothing changes.
 */
export function settleSeats(before: readonly FurnitureItem[] | undefined, after: FurnitureItem[], room: SeatRoom | (() => SeatRoom)): FurnitureItem[] {
  if (!after.some((item) => item.type === 'person' || item.sitsOn !== undefined || item.seatPlace !== undefined || item.seatPose !== undefined)) return after;
  let roomNow: SeatRoom | null = null;
  const standRoom = () => (roomNow ??= typeof room === 'function' ? room() : room);
  const old = before ? new Map(before.map((item) => [item.id, item])) : null;
  const now = new Map(after.map((item) => [item.id, item]));
  const taken: TakenPlaces = new Map();
  const next = after.slice();
  const search: number[] = [];
  const stand: Array<{ index: number; facing: number; seat: FurnitureItem | undefined }> = [];

  after.forEach((item, index) => {
    if (item.type !== 'person') {
      next[index] = withoutSeat(item);
      return;
    }
    const prev = old?.get(item.id);
    const moved = !prev || !samePlace(prev.position, item.position);
    // Stood up by the edit itself (a standing pose chosen): it stays up.
    const stoodUp = prev?.sitsOn !== undefined && item.sitsOn === undefined;
    if (moved && !stoodUp) {
      search.push(index);
      return;
    }
    if (item.sitsOn === undefined) {
      next[index] = withoutSeat(item);
      return;
    }
    const turned = (prev.rotation ?? 0) !== (item.rotation ?? 0);
    const seat = now.get(item.sitsOn);
    const seatBefore = old?.get(item.sitsOn);
    const found = seatOf(item, after);
    const place = found?.place.index ?? 0;
    const kept = !turned && seat && found && seatBefore && (seatBefore === seat || !seatMoved(seatBefore, seat)) && !taken.get(seat.id)?.has(place);
    if (kept) {
      take(taken, seat.id, place);
      return;
    }
    // Turned in place: up, facing the new way, from where the feet were.
    stand.push({ index, facing: turned ? (prev.rotation ?? 0) : (item.rotation ?? 0), seat: seatBefore ?? seat });
  });

  for (const index of search) {
    const item = after[index]!;
    const at = item.position;
    const found = at ? seatUnder(item, at, after, taken) : null;
    if (!found) {
      next[index] = withoutSeat(item);
      continue;
    }
    take(taken, found.seat.id, found.place.index);
    next[index] = withSeat(item, found.seat, found.place);
  }
  for (const { index, facing, seat } of stand) {
    const item = after[index]!;
    const up = standUp(item, next, standRoom(), { facing, seat });
    next[index] = { ...up, ...(item.rotation !== undefined ? { rotation: item.rotation } : {}) };
  }

  let changed = false;
  for (let i = 0; i < next.length; i++) {
    const item = next[i]!;
    const original = after[i]!;
    if (item === original) continue;
    const prev = old?.get(item.id);
    if (sameItem(item, original)) next[i] = original;
    else if (prev && sameItem(item, prev)) next[i] = prev;
    if (next[i] !== original) changed = true;
  }
  return changed ? next : after;
}

/**
 * A stored storey's sitters kept to real ones (schema): seat fields on
 * anything but a person go, and so do a person's whose seat isn't there,
 * is no seat, hasn't the place, or whose place an earlier sitter has.
 * Positions are left as stored. `items` itself when nothing goes.
 */
export function pruneSeats(items: FurnitureItem[]): FurnitureItem[] {
  if (!items.some((item) => item.sitsOn !== undefined || item.seatPlace !== undefined || item.seatPose !== undefined)) return items;
  const taken: TakenPlaces = new Map();
  let changed = false;
  const next = items.map((item) => {
    const found = item.type === 'person' ? seatOf(item, items) : null;
    let kept: FurnitureItem;
    if (found && !taken.get(found.seat.id)?.has(found.place.index)) {
      take(taken, found.seat.id, found.place.index);
      kept = item.seatPose !== undefined && !isSeatPose(item.seatPose) ? withoutSeatPose(item) : item;
    } else {
      kept = withoutSeat(item);
    }
    if (kept !== item) changed = true;
    return kept;
  });
  return changed ? next : items;
}

function withoutSeatPose(item: FurnitureItem): FurnitureItem {
  const { seatPose: _bad, ...rest } = item;
  return rest;
}

/** The places sitters among `items` hold, but `except`'s. */
export function takenPlaces(items: readonly FurnitureItem[], except?: string): TakenPlaces {
  const taken: TakenPlaces = new Map();
  for (const item of items) {
    if (item.id === except || item.type !== 'person' || item.sitsOn === undefined) continue;
    take(taken, item.sitsOn, item.seatPlace ?? 0);
  }
  return taken;
}

/**
 * A person as a drop where it is would leave it (#1216): sitting at the free
 * place under it, else standing. The drag and the placement ghost test
 * their red tint on this, so a person held over a free chair isn't red.
 * Anything else is returned as it is.
 */
export function asDropped(item: FurnitureItem, items: readonly FurnitureItem[]): FurnitureItem {
  if (item.type !== 'person' || !item.position) return item;
  const found = seatUnder(item, item.position, items, takenPlaces(items, item.id));
  return found ? withSeat(item, found.seat, found.place) : withoutSeat(item);
}

/**
 * `asDropped` for an item held among `items` (by id), with the items as the
 * drop would leave them: what a drag's red tint tests, in 3D and on the plan.
 * `items` itself when nothing changes.
 */
export function droppedAmong(item: FurnitureItem, items: readonly FurnitureItem[]): { item: FurnitureItem; items: readonly FurnitureItem[] } {
  const dropped = asDropped(item, items);
  if (dropped === item) return { item, items };
  return { item: dropped, items: items.map((other) => (other.id === item.id ? dropped : other)) };
}

/**
 * Copies of `sources` (the same order, fresh ids) sitting on the copies of
 * their seats: a room, a storey or a selection copied with its sofa brings
 * its sitters sitting on the copy, so the copy is no clash with it. A copy
 * whose seat wasn't copied stands (the reducer then seats it on a free
 * place under it, if any). `copies` itself when nobody sits.
 */
export function remapSeats<T extends FurnitureItem>(sources: readonly Pick<FurnitureItem, 'id'>[], copies: T[]): T[] {
  if (!copies.some((copy) => copy.sitsOn !== undefined)) return copies;
  const fresh = new Map<string, string>();
  sources.forEach((source, index) => {
    const copy = copies[index];
    if (copy) fresh.set(source.id, copy.id);
  });
  return copies.map((copy) => {
    if (copy.sitsOn === undefined) return copy;
    const on = fresh.get(copy.sitsOn);
    return on === undefined ? withoutSeat(copy) : { ...copy, sitsOn: on };
  });
}

/**
 * Whether a placed person sits on `seat` with the hips near (x, z), or
 * anywhere on it when it is a bed (a bed seats one party): the walkthrough's
 * player doesn't sit inside a figure (#1216).
 */
export function seatTakenByPlaced(items: readonly FurnitureItem[], seat: FurnitureItem, x: number, z: number): boolean {
  return items.some(
    (item) =>
      item.type === 'person' &&
      item.sitsOn === seat.id &&
      item.position !== undefined &&
      (isBedType(seat.type) || Math.hypot(item.position.x - x, item.position.z - z) < SEAT_SHARE_GAP)
  );
}
