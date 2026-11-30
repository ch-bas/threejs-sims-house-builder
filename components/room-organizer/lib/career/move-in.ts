/**
 * The move-in day (#1023): the client household lives a day in the house,
 * 07:00 to 23:00, and rates it. Headless and deterministic: the walk is the
 * live walkers' (lib/npc-path, npc-seats, npc-needs, npc-garden,
 * npc-schedule) without Three.js or a frame loop, the clock is the day's own
 * and every draw comes from a generator seeded by the commission. The same
 * house and commission always give the same day, events and stars.
 *
 * Each resident wakes in the bed the household shares out, then goes where
 * its needs and the hour send it: to wash (queueing when the bathroom is
 * taken), to the fridge or the stove and on to a chair at the table, or
 * standing up when none is free; to rest, play, read, work at a desk or go
 * out to the garden as its traits like; and to bed at night. What happened
 * (meals at the table or standing, queues, the longest walk, the stairs,
 * the garden, the desk, beds) adds to the critic's findings about the plan
 * (lib/career/critic.ts); a resident voices a finding when it meets it, at
 * most one line an hour. The findings' weights and the wishes make the
 * score; the score makes the stars.
 */

import { budgetRemaining, budgetSpent } from '../budget';
import { gardenOpen } from '../npc-garden';
import { type NeedKind, type NeedSpot, type NpcNeeds, NEED_KINDS, pickMealSpot, sitsToEat, urgency } from '../npc-needs';
import { isMealHour, needBias } from '../npc-schedule';
import { isBedType, type NpcSeat } from '../npc-seats';
import { DEALBREAKERS, critiqueHouse, homePlace } from './critic';
import { buildHouseWorld, spotPlace, walkableFootprint, type HouseWorld, type Place } from './house-world';
import type { RoomLayout } from '../types';
import type { Commission, HouseFinding, MoveInEvent, MoveInResult, Resident, ResidentTrait, WishResult } from './types';

/**
 * How the wishes are checked (K2's lib/career/wishes.ts provides one): a
 * result per wish of the commission, in its order. Without one the day
 * rates the house alone.
 */
export type WishEvaluator = (layout: RoomLayout, commission: Commission) => readonly WishResult[];

export interface MoveInOptions {
  readonly wishes?: WishEvaluator;
}

/** The day runs from ... */
export const DAY_FROM = 7;
/** ... to this hour, when the last resident is in bed. */
export const DAY_TO = 23;
/** Where the score starts before findings and wishes move it. */
export const BASE_SCORE = 60;
/** Stars: three from this score, two from the next. */
export const THREE_STARS = 80;
export const TWO_STARS = 55;
/** What a wish met or missed moves the score. */
export const WISH_MET = 5;
export const WISH_MISSED = -7;
/** One kind of finding moves the score at most this far either way. */
const KIND_CAP_BAD = -15;
const KIND_CAP_GOOD = 6;
/** Walking pace, metres per in-game hour (1.2 m/s). */
const WALK_PER_HOUR = 4320;
/** Waits for the bathroom this long (minutes) or longer are a queue worth a word. */
export const QUEUE_MINUTES = 10;
/** A wait for the bathroom counts against the house from this many minutes. */
const QUEUE_FROM = 5;
/** How many days the household lives for the rating; the first is played back. */
export const DAYS = 6;
/** A single walk to something this long (m) is remembered. */
export const LONG_TRIP = 30;
/** At most one line per resident per this many in-game hours (#1024). */
const SAY_EVERY = 1;
/** Work hours of a resident who works from home. */
const WORK_HOURS: ReadonlyArray<readonly [number, number]> = [[9, 12], [14, 17]];

/** How fast each need runs down, per in-game hour. */
const DECAY_PER_HOUR: Readonly<Record<NeedKind, number>> = { hunger: 0.2, energy: 0.05, fun: 0.22, hygiene: 0.1 };

/** How long a use takes (hours), by what is used; the rest take `USE_DEFAULT`. */
const USE_HOURS: Readonly<Record<string, number>> = {
  shower: 0.3,
  'corner-shower': 0.3,
  bathtub: 0.45,
  'freestanding-bath': 0.45,
  toilet: 0.1,
  'bathroom-sink': 0.1,
  'double-vanity': 0.1,
};
const USE_DEFAULT = 0.6;
/** Washing types: the toilet is not one (lib/npc-needs `unmetNeeds`). */
const WASH_TYPES: ReadonlySet<string> = new Set(['shower', 'corner-shower', 'bathtub', 'freestanding-bath', 'bathroom-sink', 'double-vanity']);
const BATH_TYPES: ReadonlySet<string> = new Set(['shower', 'corner-shower', 'bathtub', 'freestanding-bath']);
const DESK_TYPES: ReadonlySet<string> = new Set(['desk']);
const DESK_CHAIRS: ReadonlySet<string> = new Set(['chair', 'office-chair', 'dining-chair']);

/** What each trait draws a resident to in its spare time, and how strongly. */
const TRAIT_PULL: Readonly<Partial<Record<ResidentTrait, Readonly<Record<string, number>>>>> = {
  bookworm: { bookshelf: 4 },
  musician: { 'upright-piano': 5 },
  child: { 'toy-box': 4, tv: 2, trampoline: 4, 'swing-set': 4 },
  gardener: { 'garden-bench': 3, 'sun-lounger': 3, hammock: 3, 'picnic-table': 3, bbq: 2, pool: 2 },
  hostsDinners: { bbq: 2, 'picnic-table': 2 },
};

/** Every kind of finding the day itself makes (the critic's are `CRITIC_KINDS`). */
export const DAY_KINDS = [
  'ateAtTable',
  'ateStanding',
  'queuedBathroom',
  'noBathroomQueue',
  'longTrip',
  'everyoneHasBed',
  'sleptOnSofa',
  'sleptOnFloor',
  'couldNotEat',
  'couldNotWash',
  'nothingToDo',
  'stairsForAvoider',
  'enjoyedGarden',
  'noGarden',
  'workedAtDesk',
  'noDesk',
  'kidsPlayed',
] as const;

export type DayKind = (typeof DAY_KINDS)[number];

/** A small, fast generator: the same seed, the same draws (mulberry32). */
export function seededRandom(seed: number): () => number {
  let state = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface FloorSpot {
  readonly floor: number;
  readonly spot: NeedSpot;
  readonly place: Place;
  /** What holds it: a bathroom is taken as a whole, a seat per slot, anything else per spot. */
  readonly hold: string;
  readonly outside: boolean;
}

interface Bed {
  readonly itemId: string;
  readonly floor: number;
  readonly seat: NpcSeat;
  readonly places: number;
  readonly sleepers: string[];
}

interface Life {
  readonly resident: Resident;
  readonly index: number;
  readonly traits: ReadonlySet<ResidentTrait>;
  readonly child: boolean;
  place: Place;
  needs: NpcNeeds;
  at: number;
  /** Hour the needs were last run down to. */
  needsAt: number;
  asleep: boolean;
  bed: Bed | null;
  walked: number;
  longest: { metres: number; itemType: string; itemId: string } | null;
  lastSaid: number;
  queued: number;
  climbs: number;
  tableMeals: number;
  standingMeals: number;
  deskHours: number;
  elsewhereHours: number;
  outside: number;
  played: number;
  slept: 'bed' | 'sofa' | 'floor' | null;
}

/** A finding the day made, built at the end. */
function dayFinding(kind: DayKind, tone: 'good' | 'bad', weight: number, params: Record<string, string | number> = {}, residentId?: string, itemIds?: readonly string[]): HouseFinding {
  return { kind, tone, weight, params, ...(residentId ? { residentId } : {}), ...(itemIds && itemIds.length > 0 ? { itemIds } : {}) };
}

function hoursOfUse(spot: NeedSpot): number {
  return Object.hasOwn(USE_HOURS, spot.itemType) ? USE_HOURS[spot.itemType]! : USE_DEFAULT;
}

function traitPull(life: Life, itemType: string): number {
  let pull = 1;
  for (const trait of life.traits) {
    const table = TRAIT_PULL[trait];
    if (table && Object.hasOwn(table, itemType)) pull *= table[itemType]!;
  }
  return pull;
}

/** A cheap estimate of the walk, for choosing: straight lines, and via the nearest flight between storeys. */
function estimate(world: HouseWorld, from: Place, to: Place): number {
  if (from.floor === to.floor) return Math.hypot(to.x - from.x, to.z - from.z);
  let best = Number.POSITIVE_INFINITY;
  for (const flight of world.stairs) {
    const [a, b] = flight.lower.floor === from.floor ? [flight.lower, flight.upper] : [flight.upper, flight.lower];
    if (a.floor !== from.floor) continue;
    const rest = Math.abs(b.floor - to.floor) * 6;
    best = Math.min(best, Math.hypot(a.x - from.x, a.z - from.z) + flight.length + Math.hypot(to.x - b.x, to.z - b.z) + rest);
  }
  return Number.isFinite(best) ? best : Math.hypot(to.x - from.x, to.z - from.z) + 10 * Math.abs(to.floor - from.floor);
}

/** Share out the beds: a couple in a double, children two to a double at most, everyone else one each. */
function shareBeds(world: HouseWorld, home: Place | null, residents: readonly Life[]): void {
  const beds: Bed[] = [];
  const seen = new Set<string>();
  for (const storey of world.storeys) {
    for (const seat of storey.seats) {
      if (!isBedType(seat.itemType) || seen.has(seat.itemId)) continue;
      seen.add(seat.itemId);
      const place = { floor: storey.index, x: seat.approachX, z: seat.approachZ };
      if (home && !world.reaches(home, place)) continue;
      beds.push({ itemId: seat.itemId, floor: storey.index, seat, places: seat.places, sleepers: [] });
    }
  }
  // A bunk bed sleeps two, one a level (the walkers never climb into one; the rating counts it).
  for (const storey of world.storeys) {
    for (const item of storey.floor.items) {
      if (item.type !== 'bunk-bed' || !item.position) continue;
      const r = item.rotation ?? 0;
      const gap = item.depth / 2 + 0.35;
      const seat: NpcSeat = {
        key: `${item.id}:0`, itemId: item.id, itemType: item.type, x: item.position.x, z: item.position.z, rotation: r,
        seatHeight: 0.5, approachX: item.position.x + Math.sin(r) * gap, approachZ: item.position.z + Math.cos(r) * gap, places: 2,
      };
      const place = { floor: storey.index, x: seat.approachX, z: seat.approachZ };
      if (home && !world.reaches(home, place)) continue;
      beds.push({ itemId: item.id, floor: storey.index, seat, places: 2, sleepers: [] });
    }
  }
  const adults = residents.filter((life) => !life.child);
  const children = residents.filter((life) => life.child);
  const take = (life: Life, bed: Bed) => {
    bed.sleepers.push(life.resident.id);
    life.bed = bed;
  };
  const free = (bed: Bed) => bed.sleepers.length === 0;
  // The first two adults are the couple.
  if (adults.length >= 2) {
    const double = beds.find((bed) => free(bed) && bed.places >= 2);
    if (double) {
      take(adults[0]!, double);
      take(adults[1]!, double);
    }
  }
  for (const life of adults) {
    if (life.bed) continue;
    const bed = beds.find((b) => free(b) && b.places === 1) ?? beds.find(free);
    if (bed) take(life, bed);
  }
  for (const life of children) {
    const bed =
      beds.find((b) => free(b) && b.places === 1) ??
      beds.find((b) => b.places >= 2 && b.sleepers.length === 1 && (b.seat.itemType === 'bunk-bed' || residents.some((other) => other.child && other.resident.id === b.sleepers[0]))) ??
      beds.find(free);
    if (bed) take(life, bed);
  }
}

/**
 * A resident's habits: when it wakes and how it wakes. The same every day
 * and for every seed, so the morning rush is the house's, not the dice's
 * (#1023 review: the rating mustn't swing with the seed).
 */
function habitsOf(resident: Resident, index: number): () => number {
  let hash = 0x811c9dc5 ^ index;
  for (let i = 0; i < resident.id.length; i++) hash = Math.imul(hash ^ resident.id.charCodeAt(i), 0x01000193);
  return seededRandom(hash);
}

function wakingNeeds(resident: Resident, index: number): NpcNeeds {
  const habits = habitsOf(resident, index);
  habits();
  return { hunger: 0.3 + habits() * 0.1, energy: 0.95, fun: 0.7 + habits() * 0.2, hygiene: 0.15 + habits() * 0.1 };
}

function wakeHour(life: Life, random: () => number): number {
  if (life.traits.has('nightOwl')) return 8 + random() * 0.25;
  if (life.traits.has('earlyRiser')) return DAY_FROM;
  return DAY_FROM + (life.child ? 0.25 : 0) + random() * 0.25;
}

function bedHour(life: Life): number {
  if (life.child) return 21;
  if (life.traits.has('earlyRiser')) return 22;
  if (life.traits.has('nightOwl')) return DAY_TO - 0.05;
  return 22.5;
}

function inWorkHours(hour: number): boolean {
  return WORK_HOURS.some(([from, to]) => hour >= from && hour < to);
}

/** Chairs at a desk: where a resident who works from home works. */
function deskSeats(world: HouseWorld): FloorSpot[] {
  const out: FloorSpot[] = [];
  for (const storey of world.storeys) {
    const desks = storey.floor.items.filter((item) => item.position && DESK_TYPES.has(item.type));
    if (desks.length === 0) continue;
    for (const seat of storey.seats) {
      if (!DESK_CHAIRS.has(seat.itemType)) continue;
      const px = seat.x + Math.sin(seat.rotation) * 0.6;
      const pz = seat.z + Math.cos(seat.rotation) * 0.6;
      const desk = desks.find((item) => {
        const r = item.rotation ?? 0;
        const dx = px - item.position!.x;
        const dz = pz - item.position!.z;
        return Math.abs(dx * Math.cos(r) - dz * Math.sin(r)) <= item.width / 2 && Math.abs(dx * Math.sin(r) + dz * Math.cos(r)) <= item.depth / 2;
      });
      if (!desk) continue;
      const spot: NeedSpot = { key: `${desk.id}>${seat.key}`, itemId: desk.id, itemType: 'desk', need: 'fun', x: seat.approachX, z: seat.approachZ, heading: seat.rotation, seatKey: seat.key };
      out.push({ floor: storey.index, spot, place: spotPlace(storey.index, spot), hold: `seat:${seat.key}`, outside: false });
    }
  }
  return out;
}

/** Sort findings: the weightiest first, the kind and params breaking ties so the order never wavers. */
function byWeight(a: HouseFinding, b: HouseFinding): number {
  return Math.abs(b.weight) - Math.abs(a.weight) || a.kind.localeCompare(b.kind) || JSON.stringify(a.params).localeCompare(JSON.stringify(b.params));
}

/** The score findings and wishes give: each kind capped, wishes met or missed. */
export function scoreOf(findings: readonly HouseFinding[], wishes: readonly WishResult[]): number {
  const perKind = new Map<string, number>();
  for (const f of findings) perKind.set(f.kind, (perKind.get(f.kind) ?? 0) + f.weight);
  let score = BASE_SCORE;
  for (const total of perKind.values()) score += Math.max(KIND_CAP_BAD, Math.min(KIND_CAP_GOOD, total));
  for (const wish of wishes) score += wish.met ? WISH_MET : WISH_MISSED;
  // A house without a way in, a toilet, a kitchen or a wash, or with a storey out of reach, earns one star at most.
  if (findings.some((f) => DEALBREAKERS.has(f.kind))) score = Math.min(score, TWO_STARS - 1);
  return Math.max(0, Math.min(100, Math.round(score)));
}

/** A kind of finding as the card lists it: its strongest instance, weighed by the kind's capped total. */
export interface RankedReason {
  readonly finding: HouseFinding;
  /** The kind's capped total: what it moved the score. */
  readonly total: number;
  readonly count: number;
}

/** The findings one per kind, ranked by what each kind moved the score: the card's reasons (#1024 review). */
export function rankedReasons(findings: readonly HouseFinding[]): RankedReason[] {
  const kinds = new Map<string, { finding: HouseFinding; sum: number; count: number }>();
  for (const f of findings) {
    const known = kinds.get(f.kind);
    if (!known) kinds.set(f.kind, { finding: f, sum: f.weight, count: 1 });
    else kinds.set(f.kind, { finding: Math.abs(f.weight) > Math.abs(known.finding.weight) ? f : known.finding, sum: known.sum + f.weight, count: known.count + 1 });
  }
  return [...kinds.values()]
    .map(({ finding, sum, count }) => ({ finding, total: Math.max(KIND_CAP_BAD, Math.min(KIND_CAP_GOOD, sum)), count }))
    .filter((reason) => reason.total !== 0)
    .sort((a, b) => Math.abs(b.total) - Math.abs(a.total) || byWeight(a.finding, b.finding));
}

/** What the fee pays by stars (the career store's rule): 40 %, 75 %, all of it. */
export const STAR_PAY: Readonly<Record<1 | 2 | 3, number>> = { 1: 0.4, 2: 0.75, 3: 1 };
/** A tenth of the unspent budget is paid as a bonus, up to half the fee ... */
export const LEFTOVER_BONUS_RATE = 0.1;
/** ... and scaled by the stars: handing over nothing earns no bonus (#1023 review). */
export const STAR_BONUS: Readonly<Record<1 | 2 | 3, number>> = { 1: 0, 2: 0.5, 3: 1 };

/** What the hand-over pays, as the career store settles it (K4's `payFor`, same rule): shown on the card. */
export function moveInPay(commission: Pick<Commission, 'fee' | 'budget'>, result: Pick<MoveInResult, 'stars' | 'leftover' | 'dealbreaker'>): { fee: number; bonus: number; paid: number } {
  // A house the clients refuse pays nothing (#1023 review).
  if (result.dealbreaker) return { fee: 0, bonus: 0, paid: 0 };
  const positive = (v: number) => (Number.isFinite(v) && v > 0 ? v : 0);
  const base = positive(commission.fee);
  const fee = Math.round(base * STAR_PAY[result.stars]);
  const leftover = Math.min(positive(result.leftover), positive(commission.budget));
  const bonus = Math.round(Math.min(leftover * LEFTOVER_BONUS_RATE, base / 2) * STAR_BONUS[result.stars]);
  return { fee, bonus, paid: fee + bonus };
}

export function starsFor(score: number): 1 | 2 | 3 {
  return score >= THREE_STARS ? 3 : score >= TWO_STARS ? 2 : 1;
}

/** Funds the build left: the hard budget's remainder, else the brief's budget less what was spent. */
function leftoverOf(layout: RoomLayout, commission: Commission): number {
  const remaining = budgetRemaining(layout) ?? commission.budget - budgetSpent(layout);
  return Math.max(0, Math.round(remaining));
}

/**
 * The move-in day of `layout` for `commission`: pure and deterministic.
 * `options.wishes` checks the commission's wishes (lib/career/wishes.ts).
 */
export function runMoveIn(layout: RoomLayout, commission: Commission, options: MoveInOptions = {}): MoveInResult {
  const wishes = options.wishes ? options.wishes(layout, commission) : [];
  const leftover = leftoverOf(layout, commission);
  // A footprint the walk can't be laid on (not a number, or past any lot): one star, nothing lived.
  if (!walkableFootprint(layout)) return { stars: 1, score: 0, wishes, findings: [], events: [], leftover, dealbreaker: true };
  const world = buildHouseWorld(layout);
  const critic = critiqueHouse(world, commission.residents.length);
  // Several days, the first the one played back: one lucky morning in the bathroom doesn't make the rating (#1023 review).
  const days = Array.from({ length: DAYS }, (_, i) => liveDay(world, critic, commission, daySeed(commission.seed, i)));
  const findings = [...critic, ...morningQueue(world, commission, averageFindings(days.map((day) => day.findings)))].sort(byWeight);
  const score = scoreOf(findings, wishes);
  const refused = findings.some((f) => DEALBREAKERS.has(f.kind));
  return { stars: starsFor(score), score, wishes, findings, events: days[0]!.events, leftover, ...(refused ? { dealbreaker: true as const } : {}) };
}

/** Minutes one wash takes in the morning rush. */
const MORNING_WASH_MINUTES = 18;
/** Queue minutes (in the rush, per bathroom) that cost a point. */
const QUEUE_MINUTES_PER_POINT = 12;

/**
 * The bathroom queue weighed by the house, not the dice (#1023 review): the
 * residents up together in the morning (night owls sleep on) against the
 * bathrooms they can reach. The days still say who queued and how long.
 */
function morningQueue(world: HouseWorld, commission: Commission, found: HouseFinding[]): HouseFinding[] {
  const home = homePlace(world);
  const bathrooms = new Set<string>();
  let washes = false;
  for (const storey of world.storeys) {
    for (const spot of storey.spots) {
      if (spot.need !== 'hygiene' || !WASH_TYPES.has(spot.itemType)) continue;
      const place = spotPlace(storey.index, spot);
      if (!home || !world.reaches(home, place)) continue;
      // Only a room the critic calls a bathroom is one: a basin in the kitchen eases no morning (#1023 review).
      const room = world.roomAt(place);
      if (room?.type === 'bathroom') bathrooms.add(room.key);
      else washes = true;
    }
  }
  // Washing with no bathroom of its own (an open plan) is still one place to queue at.
  if (bathrooms.size === 0 && washes) bathrooms.add('open');
  const rest = found.filter((f) => f.kind !== 'queuedBathroom' && f.kind !== 'noBathroomQueue');
  const rush = commission.residents.filter((r) => !r.traits.includes('nightOwl')).length;
  if (bathrooms.size === 0 || commission.residents.length === 0) return rest;
  const waiting = (Math.max(0, rush - bathrooms.size) * MORNING_WASH_MINUTES) / bathrooms.size;
  if (waiting <= 0) return commission.residents.length >= 3 ? [...rest, dayFinding('noBathroomQueue', 'good', 2, { count: commission.residents.length })] : rest;
  const day = found.find((f) => f.kind === 'queuedBathroom');
  const weight = -Math.min(8, Math.round((waiting / QUEUE_MINUTES_PER_POINT) * 10) / 10);
  return [...rest, dayFinding('queuedBathroom', 'bad', weight, { minutes: Number(day?.params.minutes ?? Math.round(waiting)) }, day?.residentId)];
}

/** The seed of the `i`th day a commission's household lives: the first is the commission's own. */
function daySeed(seed: number, i: number): number {
  return i === 0 ? seed : (Math.imul(seed ^ 0x5bd1e995, 31) + Math.imul(i, 0x27d4eb2d)) | 0;
}

/** Kinds said of one resident, kept apart per resident when the days are averaged; the rest are the household's. */
const PER_RESIDENT: ReadonlySet<string> = new Set(['sleptOnSofa', 'sleptOnFloor', 'stairsForAvoider', 'enjoyedGarden', 'noGarden', 'workedAtDesk', 'noDesk']);
/** An averaged finding weighing less than this is noise and dropped. */
const MIN_WEIGHT = 0.5;

/**
 * The days' findings as one set: each kind (per resident where it is one
 * resident's) weighs the mean over all the days, its numbers the mean of
 * the days it was found on, its resident the one most often named.
 */
export function averageFindings(runs: readonly (readonly HouseFinding[])[]): HouseFinding[] {
  const groups = new Map<string, HouseFinding[]>();
  for (const run of runs) {
    for (const f of run) {
      const key = PER_RESIDENT.has(f.kind) ? `${f.kind}:${f.residentId ?? ''}` : f.kind;
      groups.set(key, [...(groups.get(key) ?? []), f]);
    }
  }
  const out: HouseFinding[] = [];
  for (const members of groups.values()) {
    const weight = members.reduce((sum, f) => sum + f.weight, 0) / Math.max(1, runs.length);
    const first = members[0]!;
    if (Math.abs(weight) < MIN_WEIGHT && first.weight !== 0) continue;
    const params: Record<string, string | number> = {};
    for (const [name, value] of Object.entries(first.params)) {
      if (typeof value !== 'number') {
        params[name] = value;
        continue;
      }
      const values = members.map((f) => f.params[name]).filter((v): v is number => typeof v === 'number');
      params[name] = Math.round(values.reduce((a, b) => a + b, 0) / values.length);
    }
    const named = new Map<string, number>();
    for (const f of members) if (f.residentId) named.set(f.residentId, (named.get(f.residentId) ?? 0) + 1);
    let residentId: string | undefined;
    for (const [id, n] of named) if (residentId === undefined || n > named.get(residentId)!) residentId = id;
    out.push({
      kind: first.kind,
      tone: first.tone,
      weight: Math.round(weight * 100) / 100,
      params,
      ...(residentId ? { residentId } : {}),
      ...(first.itemIds ? { itemIds: first.itemIds } : {}),
    });
  }
  return out;
}

/** One day of the household in the house: what happened, and what the day itself found. */
function liveDay(world: HouseWorld, critic: readonly HouseFinding[], commission: Commission, seed: number): { events: MoveInEvent[]; findings: HouseFinding[] } {
  const random = seededRandom(seed);
  const home = homePlace(world);
  const events: MoveInEvent[] = [];

  const spots: FloorSpot[] = world.storeys.flatMap((storey) =>
    storey.spots.map((spot) => {
      const place = spotPlace(storey.index, spot);
      const room = world.roomAt(place);
      // Whatever the room is called, the toilet, shower and basin in it are one bathroom: one at a time.
      const bathroom = spot.need === 'hygiene' && room !== null;
      return {
        floor: storey.index,
        spot,
        place,
        hold: bathroom ? `room:${room.key}` : spot.seatKey ? `seat:${spot.seatKey}` : `spot:${spot.key}`,
        outside: world.outside(place),
      };
    })
  );
  const desks = deskSeats(world);
  const busy = new Map<string, number>();
  const freeAt = (hold: string) => busy.get(hold) ?? 0;

  const lives: Life[] = commission.residents.map((resident, index) => ({
    resident,
    index,
    traits: new Set(resident.traits),
    child: resident.age < 18 || resident.traits.includes('child'),
    place: home ?? { floor: 0, x: 0, z: 0 },
    needs: wakingNeeds(resident, index),
    at: DAY_FROM,
    needsAt: DAY_FROM,
    asleep: true,
    bed: null,
    walked: 0,
    longest: null,
    lastSaid: Number.NEGATIVE_INFINITY,
    queued: 0,
    climbs: 0,
    tableMeals: 0,
    standingMeals: 0,
    deskHours: 0,
    elsewhereHours: 0,
    outside: 0,
    played: 0,
    slept: null,
  }));
  shareBeds(world, home, lives);
  for (const life of lives) {
    if (life.bed) life.place = { floor: life.bed.floor, x: life.bed.seat.approachX, z: life.bed.seat.approachZ };
    life.at = wakeHour(life, habitsOf(life.resident, life.index));
    life.needsAt = life.at;
  }

  const reachable = (life: Life, target: FloorSpot) => home !== null && world.reaches(life.place, target.place);
  const can = (need: NeedKind, test: (spot: NeedSpot) => boolean = () => true) =>
    home !== null && spots.some((s) => s.spot.need === need && !s.spot.meal && test(s.spot) && world.reaches(home, s.place));
  const canEat = can('hunger');
  const canWash = can('hygiene', (spot) => WASH_TYPES.has(spot.itemType));
  const canPlay = can('fun');

  // Voice lines (#1024): what the critic found about the things a resident uses.
  const voiced = new Set<string>();
  const say = (life: Life, hour: number, finding: HouseFinding) => {
    const key = `${finding.kind}:${JSON.stringify(finding.params)}:${(finding.itemIds ?? []).join(',')}`;
    if (hour - life.lastSaid < SAY_EVERY || voiced.has(key) || hour >= DAY_TO) return;
    voiced.add(key);
    life.lastSaid = hour;
    events.push({ hour, residentId: life.resident.id, what: 'said', finding: { ...finding, residentId: life.resident.id } });
  };
  const react = (life: Life, hour: number, itemId: string) => {
    let best: HouseFinding | null = null;
    for (const finding of critic) {
      if (!finding.itemIds?.includes(itemId)) continue;
      if (!best || byWeight(finding, best) < 0) best = finding;
    }
    if (best) say(life, hour, best);
  };

  const decay = (life: Life, hour: number) => {
    const hours = Math.max(0, hour - life.needsAt);
    for (const need of NEED_KINDS) life.needs[need] = Math.max(0, life.needs[need] - hours * DECAY_PER_HOUR[need]);
    life.needsAt = hour;
  };

  /** Walk to a place; the hour of arrival, or null when it can't be reached. */
  const walk = (life: Life, to: Place, target: { itemType: string; itemId: string }, remember = true): number | null => {
    const metres = world.distance(life.place, to);
    if (!Number.isFinite(metres)) return null;
    life.walked += metres;
    if (to.floor !== life.place.floor) life.climbs += Math.abs(to.floor - life.place.floor);
    if (remember && (!life.longest || metres > life.longest.metres)) life.longest = { metres, itemType: target.itemType, itemId: target.itemId };
    const wasOutside = world.outside(life.place);
    life.place = to;
    const arrive = life.at + metres / WALK_PER_HOUR;
    if (!wasOutside && world.outside(to)) {
      life.outside++;
      events.push({ hour: arrive, residentId: life.resident.id, what: 'wentOutside', itemId: target.itemId });
    }
    return arrive;
  };

  /** Use a spot from `start` for `hours`; the hour it ends. */
  const occupy = (life: Life, target: FloorSpot, start: number, hours: number, what: MoveInEvent['what'] | null): number => {
    const end = start + hours;
    busy.set(target.hold, end);
    if (what) events.push({ hour: start, residentId: life.resident.id, what, itemId: target.spot.itemId });
    react(life, start + Math.min(hours / 2, 0.1), target.spot.itemId);
    return end;
  };

  /** The pick among candidates, weighted; one draw per candidate. */
  const pick = (candidates: ReadonlyArray<{ target: FloorSpot; weight: number }>): FloorSpot | null => {
    let chosen: FloorSpot | null = null;
    let total = 0;
    for (const { target, weight } of candidates) {
      if (weight <= 0) continue;
      total += weight;
      if (random() * total < weight) chosen = target;
    }
    return chosen;
  };

  const eat = (life: Life, kitchen: FloorSpot, start: number): number => {
    const hour = start;
    const meal = isMealHour(hour);
    const cook = meal ? (life.traits.has('cook') && hour > 17 ? 0.6 : 0.3) : 0.1;
    let at = occupy(life, kitchen, start, cook, null);
    life.needs.hunger = 1;
    if (!sitsToEat(hour, random)) {
      events.push({ hour: at, residentId: life.resident.id, what: 'ate', itemId: kitchen.spot.itemId });
      return at + 0.1;
    }
    const mealSpots = spots.filter((s) => s.spot.meal && s.floor === kitchen.floor && freeAt(s.hold) <= at && reachable(life, s));
    const chosen = pickMealSpot(mealSpots.map((s) => s.spot), kitchen.place.x, kitchen.place.z, () => true, random);
    const table = chosen ? mealSpots.find((s) => s.spot === chosen)! : null;
    if (table) {
      life.at = at;
      const arrive = walk(life, table.place, table.spot) ?? at;
      at = occupy(life, table, arrive, meal ? 0.4 : 0.2, 'ate');
      if (meal) life.tableMeals++;
    } else if (meal) {
      events.push({ hour: at, residentId: life.resident.id, what: 'ateStanding', itemId: kitchen.spot.itemId });
      life.standingMeals++;
      const standing = critic.find((f) => f.kind === 'noTable' || f.kind === 'tableTooSmall');
      say(life, at + 0.05, standing ?? dayFinding('ateStanding', 'bad', -3, { count: 1 }, life.resident.id));
      at += 0.25;
    } else {
      events.push({ hour: at, residentId: life.resident.id, what: 'ate', itemId: kitchen.spot.itemId });
      at += 0.1;
    }
    return at;
  };

  const goToBed = (life: Life) => {
    const hour = Math.max(life.at, bedHour(life));
    life.at = hour;
    life.asleep = true;
    if (life.bed) {
      const place = { floor: life.bed.floor, x: life.bed.seat.approachX, z: life.bed.seat.approachZ };
      const arrive = walk(life, place, { itemType: life.bed.seat.itemType, itemId: life.bed.itemId }, false) ?? hour;
      events.push({ hour: Math.min(DAY_TO, arrive), residentId: life.resident.id, what: 'slept', itemId: life.bed.itemId });
      life.slept = 'bed';
      return;
    }
    const sofa = spots.find((s) => s.spot.need === 'energy' && !isBedType(s.spot.itemType) && !s.outside && freeAt(s.hold) <= hour && reachable(life, s));
    if (sofa) {
      const arrive = walk(life, sofa.place, sofa.spot, false) ?? hour;
      busy.set(sofa.hold, DAY_TO + 8);
      events.push({ hour: Math.min(DAY_TO, arrive), residentId: life.resident.id, what: 'slept', itemId: sofa.spot.itemId });
      life.slept = 'sofa';
    } else {
      events.push({ hour, residentId: life.resident.id, what: 'slept' });
      life.slept = 'floor';
    }
  };

  /** One step of a resident's day: where it goes next and what it does there. */
  const step = (life: Life) => {
    const hour = life.at;
    decay(life, hour);
    if (hour >= bedHour(life) || hour >= DAY_TO - 0.1) {
      goToBed(life);
      return;
    }
    const bias = needBias(hour);
    const garden = gardenOpen('clear', hour);
    const candidates: Array<{ target: FloorSpot; weight: number }> = [];
    for (const target of spots) {
      const { spot } = target;
      if (spot.meal || (target.outside && !garden)) continue;
      // Napping in a bed by day is for the one who sleeps in it.
      if (isBedType(spot.itemType) && life.bed?.itemId !== spot.itemId) continue;
      const pull = urgency(life.needs, spot.need, bias[spot.need] ?? 0);
      if (pull <= 0 || !reachable(life, target)) continue;
      const wait = Math.max(0, freeAt(target.hold) - hour);
      if (wait > 0 && spot.need !== 'hygiene') continue;
      const distance = estimate(world, life.place, target.place) + (life.traits.has('avoidsStairs') && target.floor !== life.place.floor ? 25 : 0);
      // In the morning a shower or a bath, not just the basin.
      const bath = spot.need === 'hygiene' && hour < 10 && BATH_TYPES.has(spot.itemType) ? 3 : 1;
      const weight = ((pull * pull) / (1 + distance / 4)) * traitPull(life, spot.itemType) * bath / (1 + wait * 6);
      candidates.push({ target, weight });
    }
    const pressing = candidates.some(({ weight }) => weight > 0.02);

    if (!pressing && life.traits.has('worksFromHome') && inWorkHours(hour)) {
      const desk = desks.find((d) => freeAt(d.hold) <= hour && reachable(life, d));
      const elsewhere = desk ?? spots.find((s) => s.spot.meal && freeAt(s.hold) <= hour && reachable(life, s)) ?? null;
      if (elsewhere) {
        const arrive = walk(life, elsewhere.place, elsewhere.spot) ?? hour;
        const hours = 1.5;
        life.at = occupy(life, elsewhere, arrive, hours, 'worked');
        if (desk) life.deskHours += hours;
        else life.elsewhereHours += hours;
        return;
      }
      life.elsewhereHours += 1;
      events.push({ hour, residentId: life.resident.id, what: 'worked' });
      life.at = hour + 1;
      return;
    }

    let target = pressing ? pick(candidates) : null;
    let leisure = false;
    if (!target) {
      // Nothing presses: spare time, where the traits like to spend it.
      const spare: Array<{ target: FloorSpot; weight: number }> = [];
      for (const s of spots) {
        if (s.spot.meal || (s.outside && !garden) || freeAt(s.hold) > hour) continue;
        if (s.spot.need !== 'fun' && !(s.spot.need === 'energy' && !isBedType(s.spot.itemType))) continue;
        if (!reachable(life, s)) continue;
        spare.push({ target: s, weight: traitPull(life, s.spot.itemType) / (1 + estimate(world, life.place, s.place) / 4) });
      }
      target = pick(spare);
      leisure = true;
    }
    if (!target) {
      events.push({ hour, residentId: life.resident.id, what: 'rested' });
      life.at = hour + 0.5;
      return;
    }

    const arrive = walk(life, target.place, target.spot);
    if (arrive === null) {
      life.at = hour + 0.25;
      return;
    }
    let start = arrive;
    const wait = freeAt(target.hold) - arrive;
    if (wait > 0) {
      events.push({ hour: arrive, residentId: life.resident.id, what: 'queued', itemId: target.spot.itemId });
      life.queued += wait * 60;
      start = arrive + wait;
      if (life.queued >= QUEUE_MINUTES) say(life, arrive + 0.05, dayFinding('queuedBathroom', 'bad', 0, { minutes: Math.round(life.queued) }, life.resident.id, [target.spot.itemId]));
    }
    life.at = start;
    const need = target.spot.need;
    if (need === 'hunger') {
      life.at = eat(life, target, start);
      return;
    }
    const hours = leisure ? 0.75 + random() * 0.5 : hoursOfUse(target.spot);
    const what: MoveInEvent['what'] = need === 'hygiene' ? 'washed' : need === 'fun' ? 'played' : 'rested';
    life.at = occupy(life, target, start, hours, what);
    if (need === 'fun') life.played++;
    life.needs[need] = need === 'hygiene' && !WASH_TYPES.has(target.spot.itemType) ? Math.max(life.needs[need], 0.6) : 1;
  };

  for (const life of lives) events.push({ hour: life.at, residentId: life.resident.id, what: 'woke', ...(life.bed ? { itemId: life.bed.itemId } : {}) });
  for (const life of lives) life.asleep = false;
  // Always the resident with the earliest hour next, ties in household order.
  for (let guard = 0; guard < 4000; guard++) {
    let next: Life | null = null;
    for (const life of lives) if (!life.asleep && (!next || life.at < next.at)) next = life;
    if (!next) break;
    step(next);
  }

  const findings: HouseFinding[] = [];
  // Beds.
  const unbedded = lives.filter((life) => life.slept !== 'bed');
  for (const life of unbedded) {
    findings.push(life.slept === 'sofa' ? dayFinding('sleptOnSofa', 'bad', -8, {}, life.resident.id) : dayFinding('sleptOnFloor', 'bad', -12, {}, life.resident.id));
  }
  if (lives.length > 0 && unbedded.length === 0) findings.push(dayFinding('everyoneHasBed', 'good', 4, { count: lives.length }));
  // Meals.
  const standing = lives.reduce((sum, life) => sum + life.standingMeals, 0);
  const atTable = lives.reduce((sum, life) => sum + life.tableMeals, 0);
  if (standing > 0) {
    const who = lives.find((life) => life.standingMeals > 0)!;
    findings.push(dayFinding('ateStanding', 'bad', -Math.min(9, 3 * standing), { count: standing }, who.resident.id));
  } else if (atTable >= lives.length && lives.length > 0) {
    findings.push(dayFinding('ateAtTable', 'good', 5, { count: atTable }));
  }
  // The bathroom.
  const queuer = [...lives].sort((a, b) => b.queued - a.queued || a.index - b.index)[0];
  if (queuer && queuer.queued >= QUEUE_FROM) {
    // Grows with the wait, without steps: a few minutes more is a little worse, not a point.
    findings.push(dayFinding('queuedBathroom', 'bad', -Math.min(8, (queuer.queued - QUEUE_FROM) / 4), { minutes: Math.round(queuer.queued) }, queuer.resident.id));
  } else if (lives.length >= 3 && lives.every((life) => life.queued < 5)) {
    findings.push(dayFinding('noBathroomQueue', 'good', 2, { count: lives.length }));
  }
  // The longest walk to anything.
  const walker = [...lives].sort((a, b) => (b.longest?.metres ?? 0) - (a.longest?.metres ?? 0) || a.index - b.index)[0];
  if (walker?.longest && walker.longest.metres >= LONG_TRIP) {
    findings.push(dayFinding('longTrip', 'bad', -3, { metres: Math.round(walker.longest.metres), item: walker.longest.itemType }, walker.resident.id, [walker.longest.itemId]));
  }
  // What the house lacks altogether.
  if (lives.length > 0 && !canEat) findings.push(dayFinding('couldNotEat', 'bad', -15));
  if (lives.length > 0 && !canWash) findings.push(dayFinding('couldNotWash', 'bad', -12));
  if (lives.length > 0 && !canPlay) findings.push(dayFinding('nothingToDo', 'bad', -4));
  // Traits.
  for (const life of lives) {
    const id = life.resident.id;
    if (life.traits.has('avoidsStairs') && life.climbs > 0) findings.push(dayFinding('stairsForAvoider', 'bad', -2 * Math.min(3, life.climbs), { count: life.climbs }, id));
    if (life.traits.has('gardener')) findings.push(life.outside > 0 ? dayFinding('enjoyedGarden', 'good', 3, {}, id) : dayFinding('noGarden', 'bad', -3, {}, id));
    if (life.traits.has('worksFromHome')) {
      if (life.deskHours > 0 && life.elsewhereHours === 0) findings.push(dayFinding('workedAtDesk', 'good', 3, { hours: life.deskHours }, id));
      else if (life.elsewhereHours > 0) findings.push(dayFinding('noDesk', 'bad', -4, {}, id));
    }
  }
  const kid = lives.find((life) => life.child && life.played > 0);
  if (kid) findings.push(dayFinding('kidsPlayed', 'good', 2, {}, kid.resident.id));

  events.sort((a, b) => a.hour - b.hour || lifeIndex(lives, a.residentId) - lifeIndex(lives, b.residentId));
  return { events, findings };
}

function lifeIndex(lives: readonly Life[], id: string): number {
  return lives.findIndex((life) => life.resident.id === id);
}
