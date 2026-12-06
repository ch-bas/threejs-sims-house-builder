/**
 * Commissions (#1022): a client household, a lot, funds and wishes, all
 * drawn from a seed. Pure and deterministic: the same seed and level give
 * the same client, so a house needs to store only its `CommissionRef`.
 *
 * Funds are priced, not guessed: the household's basics (a bed for
 * everyone, a kitchen, a bathroom, a table, a sofa, a door, windows, stairs
 * for each storey above the ground) plus what each wish takes
 * (`wishShopping`), at the cheapest tier-1 catalogue price, times a slack
 * that narrows with the level. A brief is always winnable inside its funds.
 *
 * A commission sits on the challenge machinery: its house starts as an
 * empty lot with the funds and the hard budget on, like a challenge brief,
 * and carries `layout.commission` instead of `layout.challenge`.
 */
import { budgetOf, budgetRemaining, isHardBudgetOn } from '../budget';
import { canonicalJson } from '../challenges';
import { DEFAULT_ROOF, FURNITURE_CATALOG, MAX_FLOORS, MAX_ROOM_DIMENSION } from '../constants';
import { formatMoney } from '../format';
import { t } from '../i18n';
import { INITIAL_GROUND_FLOOR } from '../initial-layout';
import { CAREER_LEVELS } from './levels';
import { FIRST_NAME_KEYS, houseNameEnglish, isHouseholdKey, type HouseholdKey } from './names';
import { BASINS, COOKERS, FRIDGES, LIVING, TABLES, TOILETS, WINDOWS, WISH_IDS, WISH_TRAIT, windowCount, wishShopping, type ShoppingLine } from './wish-data';
import type { FloorLayout, NeighbourSpec, RoomLayout } from '../types';
import type { CareerLevel, Commission, CommissionBrief, CommissionRef, LotKind, LotSpec, Resident, ResidentTrait, WishId } from './types';

export interface CommissionOptions {
  /** The daily brief's date (YYYY-MM-DD); seeds from the date (#1027). */
  readonly daily?: string;
  /** The quick first job (#1029). */
  readonly quick?: true;
}

// --- Seeded randomness ------------------------------------------------------

/** A seed as the generator reads it: a whole number in 0…2³²−1 (anything else folds into that range). */
export function normalSeed(seed: number): number {
  return Number.isFinite(seed) ? Math.trunc(seed) >>> 0 : 0;
}

/** mulberry32: small, fast, good enough for picking names. */
function rng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let x = state;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

type Rand = () => number;

function int(rand: Rand, min: number, max: number): number {
  return min + Math.floor(rand() * (max - min + 1));
}

function pick<T>(rand: Rand, list: readonly T[]): T {
  return list[Math.floor(rand() * list.length)]!;
}

function shuffled<T>(rand: Rand, list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

// --- Levels -----------------------------------------------------------------

/** The level's row; a level past the table plays as the last one, below it as the first. */
export function levelSpec(level: number): CareerLevel {
  const whole = Number.isFinite(level) ? Math.trunc(level) : 1;
  return CAREER_LEVELS.find((row) => row.level === whole) ?? (whole > 1 ? CAREER_LEVELS[CAREER_LEVELS.length - 1]! : CAREER_LEVELS[0]!);
}

/** The highest level there is. */
export function topLevel(): number {
  return CAREER_LEVELS[CAREER_LEVELS.length - 1]?.level ?? 1;
}

/** A level as the generator reads it: a whole number from 1 to the top level. */
export function normalLevel(level: number): number {
  return Number.isFinite(level) ? Math.min(topLevel(), Math.max(1, Math.trunc(level))) : 1;
}

/**
 * The daily brief's seed for a date (#1027): FNV-1a over the date's
 * characters, then a final mix. The daily track seeds `generateCommission`
 * with exactly this, so a stored daily ref can be checked against its date.
 */
export function dailySeed(date: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < date.length; i++) {
    hash ^= date.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35);
  hash ^= hash >>> 16;
  return hash >>> 0;
}

/** Whether `date` is a real calendar day written YYYY-MM-DD. */
export function isCalendarDate(date: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return false;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const day = new Date(Date.UTC(y, m - 1, d));
  return day.getUTCFullYear() === y && day.getUTCMonth() === m - 1 && day.getUTCDate() === d;
}

// --- Households ---------------------------------------------------------------

/** Traits an adult may have (children have 'child', and sometimes one more). */
const ADULT_TRAITS: readonly ResidentTrait[] = ['cook', 'worksFromHome', 'avoidsStairs', 'hostsDinners', 'gardener', 'bookworm', 'nightOwl', 'earlyRiser', 'musician'];
const CHILD_EXTRA: readonly ResidentTrait[] = ['bookworm', 'musician', 'gardener', 'earlyRiser'];

interface HouseholdShape {
  readonly key: HouseholdKey;
  readonly adults: number;
  readonly children: number;
  readonly elders: number;
}

/** The households a level offers, larger ones higher up. */
function householdShape(rand: Rand, level: number): HouseholdShape {
  const shapes: HouseholdShape[] = [
    { key: 'couple', adults: 2, children: 0, elders: 0 },
    { key: 'singleParent', adults: 1, children: 1, elders: 0 },
    { key: 'flatmates', adults: 2, children: 0, elders: 0 },
  ];
  if (level >= 2) {
    shapes.push({ key: 'family', adults: 2, children: int(rand, 1, 2), elders: 0 });
    shapes.push({ key: 'grandparents', adults: 0, children: 0, elders: 2 });
    shapes.push({ key: 'flatmates', adults: 3, children: 0, elders: 0 });
    shapes.push({ key: 'singleParent', adults: 1, children: 2, elders: 0 });
  }
  if (level >= 3) {
    shapes.push({ key: 'family', adults: 2, children: int(rand, 2, 3), elders: 0 });
    shapes.push({ key: 'threeGenerations', adults: 2, children: 1, elders: 1 });
  }
  if (level >= 4) {
    shapes.push({ key: 'threeGenerations', adults: 2, children: 2, elders: 1 });
    shapes.push({ key: 'flatmates', adults: 4, children: 0, elders: 0 });
  }
  return pick(rand, shapes);
}

function makeResidents(rand: Rand, shape: HouseholdShape, level: number): Resident[] {
  const names = shuffled(rand, FIRST_NAME_KEYS);
  const residents: Resident[] = [];
  const traitsPer = level >= 3 ? 2 : 1;
  const add = (age: number, traits: ResidentTrait[]) => {
    residents.push({ id: `r${residents.length}`, nameKey: names[residents.length]!, age, traits });
  };
  for (let i = 0; i < shape.adults; i++) {
    const own = shuffled(rand, ADULT_TRAITS.filter((trait) => trait !== 'avoidsStairs')).slice(0, int(rand, 1, traitsPer));
    add(int(rand, 24, 52), own);
  }
  for (let i = 0; i < shape.elders; i++) {
    // Stairs are what elders most often mind.
    const own: ResidentTrait[] = rand() < 0.7 ? ['avoidsStairs'] : [];
    own.push(pick(rand, ADULT_TRAITS.filter((trait) => trait !== 'avoidsStairs' && trait !== 'worksFromHome')));
    add(int(rand, 66, 84), own);
  }
  for (let i = 0; i < shape.children; i++) {
    const own: ResidentTrait[] = ['child'];
    if (rand() < 0.4) own.push(pick(rand, CHILD_EXTRA));
    add(int(rand, 3, 14), own);
  }
  return residents;
}

// --- Lots -------------------------------------------------------------------

/** Floor a resident wants, m², beyond a shared core. */
const AREA_PER_RESIDENT = 14;
const AREA_CORE = 24;
/** Share of briefs that want three storeys, once a level opens them (#1134). */
const TALL_HOUSE_SHARE = 0.35;
/** Of those, the share that want four, once a level opens a fourth. */
const FOURTH_STOREY_SHARE = 0.4;
/** Mixes the seed for the tall-house roll's own stream: never the brief's main one. */
const TALL_STREAM = 0x2545f491;

/** `tall`: the tall-house roll's own stream (#1134), apart from `rand` so the rest of a brief draws as before. */
function makeLot(rand: Rand, spec: CareerLevel, residents: number, tall: Rand): LotSpec {
  const kind = pick(rand, spec.lots);
  let width: number;
  let depth: number;
  switch (kind) {
    case 'narrow':
      width = 6;
      depth = int(rand, 9, 11);
      break;
    case 'corner':
      width = int(rand, 9, 11);
      depth = int(rand, 8, 9);
      break;
    case 'wideGarden':
      width = int(rand, 10, 12);
      depth = int(rand, 7, 8);
      break;
    case 'sloped':
      width = int(rand, 8, 10);
      depth = int(rand, 8, 9);
      break;
    case 'starter':
    default:
      width = int(rand, 7, 9);
      depth = int(rand, 6, 8);
      break;
  }
  const wanted = AREA_CORE + AREA_PER_RESIDENT * residents;
  const maxFloors = Math.max(1, spec.maxFloors);
  let floors = Math.min(maxFloors, Math.max(1, Math.ceil(wanted / (width * depth))));
  // Now and then a small household gets a second storey anyway, where it may.
  if (floors === 1 && maxFloors > 1 && rand() < 0.3) floors = 2;
  // Once a level opens a third storey, some clients want a tall house: three
  // storeys, and where a fourth is open, now and then four (#1134). Levels
  // that open no third storey roll nothing; the roll has a stream of its own,
  // so every other draw of a brief (household, lot, wishes) is as it was.
  if (maxFloors >= 3 && tall() < TALL_HOUSE_SHARE) {
    floors = Math.max(floors, 3);
    if (maxFloors >= 4 && tall() < FOURTH_STOREY_SHARE) floors = 4;
  }
  // Where no more storeys may be had, the lot grows instead.
  while (width * depth * floors < wanted) {
    if (kind === 'narrow') depth += 1;
    else if (width <= depth) width += 1;
    else depth += 1;
  }
  return { kind, width, depth, floors };
}

// --- Wishes -------------------------------------------------------------------

/** Whether a wish makes sense for this household on this lot, at this level. */
function wishFits(id: WishId, residents: readonly Resident[], lot: LotSpec, spec: CareerLevel): boolean {
  switch (id) {
    case 'noStairsNeeded':
    case 'bathroomEveryFloor':
      return lot.floors > 1;
    case 'kidsShareBedroom':
      return residents.filter((resident) => resident.traits.includes('child')).length >= 2;
    case 'musicCorner':
      // Pianos and hi-fis are beyond the basic catalogue.
      return spec.catalogueTier >= 2;
    default:
      return true;
  }
}

/** Wishes any household may have when its residents' own run short. */
const SHARED_WISHES: readonly WishId[] = ['tableSeatsEveryone', 'gardenSeat', 'brightRooms', 'underBudget', 'bathroomEveryFloor', 'bedroomAwayFromLiving'];

function pickWishes(rand: Rand, residents: readonly Resident[], lot: LotSpec, spec: CareerLevel): WishId[] {
  const count = Math.max(1, Math.min(5, spec.wishes));
  const traits = new Set(residents.flatMap((resident) => resident.traits));
  const own = shuffled(
    rand,
    (Object.keys(WISH_TRAIT) as WishId[]).filter((id) => {
      const trait = WISH_TRAIT[id];
      return trait !== null && traits.has(trait);
    })
  );
  const wishes: WishId[] = [];
  for (const id of [...own, ...shuffled(rand, SHARED_WISHES)]) {
    if (wishes.length >= count) break;
    if (!wishes.includes(id) && wishFits(id, residents, lot, spec)) wishes.push(id);
  }
  return wishes;
}

// --- Prices -----------------------------------------------------------------

/**
 * The types every catalogue tier has (#1026): funds are priced from these
 * where a wish accepts one, so a level-1 brief never leans on an item its
 * level can't place. Wishes with no basic type (the music corner) are
 * priced at their cheapest and offered only from tier 2.
 */
export const BASIC_TYPES: readonly string[] = [
  'chair', 'dining-chair', 'armchair', 'sofa', 'bench', 'table', 'dining-table', 'coffee-table', 'desk', 'bed', 'single-bed', 'cot', 'nightstand', 'wardrobe',
  'bookshelf', 'fridge', 'stove', 'kitchen-sink', 'counter', 'toilet', 'bathroom-sink', 'bathtub', 'shower', 'tv', 'lamp', 'floor-lamp', 'plant',
  'rug', 'garden-bench', 'picnic-table', 'stairs', 'door', 'window',
];

/** Cheapest catalogue price of each type (doors and windows come in styles). */
const CHEAPEST = new Map<string, number>();
for (const entry of FURNITURE_CATALOG) {
  const known = CHEAPEST.get(entry.type);
  if (known === undefined || entry.price < known) CHEAPEST.set(entry.type, entry.price);
}

/** The cheapest price for one of `types`: a basic one if any qualifies, else any. */
export function cheapestOf(types: readonly string[]): number {
  const basic = types.filter((type) => BASIC_TYPES.includes(type));
  const prices = (basic.length > 0 ? basic : types).map((type) => CHEAPEST.get(type)).filter((price): price is number => price !== undefined);
  return prices.length > 0 ? Math.min(...prices) : 0;
}

/** Households with a couple in them, who share a double bed. */
const SHARED_BED: ReadonlySet<string> = new Set<HouseholdKey>(['couple', 'family', 'grandparents', 'threeGenerations']);

/** What any household needs bought to live in the house, whatever it wished for: children's single beds cover sharing a room. */
export function basicShopping(commission: Pick<Commission, 'residents' | 'lot' | 'householdKey'>): readonly ShoppingLine[] {
  const residents = commission.residents.length;
  // A couple shares a double bed; everyone else gets one of their own.
  const children = commission.residents.filter((resident) => resident.traits.includes('child')).length;
  // A couple shares a double bed; every other grown-up and every child sleeps in a single one.
  const doubles = SHARED_BED.has(commission.householdKey) && residents - children >= 2 ? 1 : 0;
  const singles = residents - children - 2 * doubles;
  return [
    // A fold-down wall bed is a double too (#1114).
    { types: ['bed', 'wall-bed'], count: doubles },
    { types: ['single-bed', 'bed', 'wall-bed'], count: singles },
    { types: ['single-bed'], count: children },
    { types: FRIDGES, count: 1 },
    { types: COOKERS, count: 1 },
    { types: ['counter'], count: 1 },
    { types: ['kitchen-sink'], count: 1 },
    { types: TOILETS, count: 1 },
    { types: BASINS, count: 1 },
    { types: ['shower', 'bathtub', 'level-access-shower'], count: 1 },
    { types: TABLES, count: 1 },
    { types: ['chair', 'dining-chair'], count: residents },
    { types: LIVING.filter((type) => type !== 'tv'), count: 1 },
    { types: ['lamp', 'floor-lamp'], count: 1 },
    { types: ['door'], count: 1 },
    { types: WINDOWS, count: 2 },
    { types: ['stairs'], count: commission.lot.floors - 1 },
  ];
}

function priceOf(lines: readonly ShoppingLine[]): number {
  return lines.reduce((sum, line) => sum + Math.max(0, line.count) * cheapestOf(line.types), 0);
}

/** The cheapest the brief can be won for: the basics plus every wish. */
export function cheapestBuild(commission: Pick<Commission, 'residents' | 'lot' | 'householdKey' | 'wishes'>): number {
  const windows = windowCount({ width: commission.lot.width, height: commission.lot.depth });
  return priceOf(basicShopping(commission)) + commission.wishes.reduce((sum, id) => sum + priceOf(wishShopping(id, commission, windows)), 0);
}

/** Funds over the cheapest build, by level: room to choose at first, tighter later. Never under 1.25, the thrift wish's margin. */
const SLACK: readonly number[] = [1.6, 1.5, 1.4, 1.32, 1.25];

function slackFor(level: number): number {
  return SLACK[Math.min(SLACK.length, level) - 1] ?? SLACK[SLACK.length - 1]!;
}

function roundUp(amount: number, step: number): number {
  return Math.ceil(amount / step) * step;
}

// --- Generation -------------------------------------------------------------

/** A commission's id: `c-<seed>-<level>`, `daily-<date>`, or `quick`. */
export function commissionId(seed: number, level: number, options: CommissionOptions = {}): string {
  if (options.quick) return 'quick';
  if (options.daily !== undefined) return `daily-${options.daily}`;
  return `c-${normalSeed(seed)}-${normalLevel(level)}`;
}

/** The quick first job (#1029): always the same small brief, whatever the seed. */
function quickCommission(seed: number): Commission {
  const residents: Resident[] = [
    { id: 'r0', nameKey: 'maya', age: 29, traits: ['cook'] },
    { id: 'r1', nameKey: 'leo', age: 31, traits: ['gardener'] },
  ];
  const base = {
    householdKey: 'couple' as const,
    residents,
    lot: { kind: 'starter' as const, width: 6, depth: 5, floors: 1 },
    wishes: ['kitchenWithWorktop', 'gardenSeat'] as WishId[],
  };
  const budget = roundUp(cheapestBuild(base) * slackFor(1), 500);
  return { id: 'quick', seed: normalSeed(seed), level: 1, ...base, budget, fee: feeFor(budget, 1), quick: true };
}

/**
 * The most funds a level's brief can ever be given, from the generator's own
 * rules: the largest household (5 residents, none sharing a bed, every
 * trait), every wish at once, the level's most storeys on a lot bigger than
 * any it makes, times the level's slack. A stored brief may hold at most
 * twice this (`repairBrief`).
 */
export function budgetCeiling(level: number): number {
  const clean = normalLevel(level);
  const spec = levelSpec(clean);
  const residents: Resident[] = Array.from({ length: 5 }, (_, i) => ({ id: `r${i}`, nameKey: 'ada', age: 40, traits: [...ADULT_TRAITS] }));
  const draft = { householdKey: 'flatmates' as const, residents, lot: { kind: 'starter' as const, width: 16, depth: 12, floors: Math.max(1, spec.maxFloors) }, wishes: WISH_IDS };
  return roundUp(cheapestBuild(draft) * slackFor(clean), 500);
}

/** The architect's fee for a brief's funds: always worked out, never read from a save. */
export function feeFor(budget: number, level: number): number {
  return roundUp(budget * 0.1 + normalLevel(level) * 150, 50);
}

/** The commission a seed and level give: the same inputs always give the same commission. */
export function generateCommission(seed: number, level: number, options: CommissionOptions = {}): Commission {
  if (options.quick) return quickCommission(seed);
  const cleanSeed = normalSeed(seed);
  const cleanLevel = normalLevel(level);
  const spec = levelSpec(cleanLevel);
  // The level stirs the seed, so one seed at two levels gives two clients.
  const rand = rng(cleanSeed ^ Math.imul(cleanLevel, 0x9e3779b1));
  const shape = householdShape(rand, cleanLevel);
  const residents = makeResidents(rand, shape, cleanLevel);
  const lot = makeLot(rand, spec, residents.length, rng(cleanSeed ^ Math.imul(cleanLevel, TALL_STREAM)));
  const wishes = pickWishes(rand, residents, lot, spec);
  const draft = { householdKey: shape.key, residents, lot, wishes };
  const budget = roundUp(cheapestBuild(draft) * slackFor(cleanLevel), 500);
  return {
    id: commissionId(cleanSeed, cleanLevel, options),
    seed: cleanSeed,
    level: cleanLevel,
    ...draft,
    budget,
    fee: feeFor(budget, cleanLevel),
    ...(options.daily !== undefined ? { daily: options.daily } : {}),
  };
}

/** How many seeds past the three the offers try before they give up on a full set. */
const OFFER_SEED_TRIES = 512;

/**
 * Three offers for the player's level, varied by `seed`. A commission whose
 * id `taken` names (one already in the career history: each is paid once)
 * is never offered, nor one twice: its slot takes the next seed's client.
 * With nothing taken, the seeds are `seed × 3 + 0, 1, 2`, as ever.
 */
export function offersFor(level: number, seed: number, taken: (id: string) => boolean = () => false): readonly Commission[] {
  const offers: Commission[] = [];
  const seen = new Set<string>();
  const first = normalSeed(seed) * 3;
  for (let i = 0; offers.length < 3 && i < 3 + OFFER_SEED_TRIES; i++) {
    const commission = generateCommission(first + i, level);
    if (seen.has(commission.id) || taken(commission.id)) continue;
    seen.add(commission.id);
    offers.push(commission);
  }
  return offers;
}

/** The brief part of a commission, as a house stores it. */
export function commissionBrief(commission: Commission): CommissionBrief {
  const { householdKey, residents, lot, budget, fee, wishes } = commission;
  return { householdKey, residents, lot, budget, fee, wishes };
}

function regenerate(ref: Pick<CommissionRef, 'seed' | 'level' | 'daily' | 'quick'>): Commission {
  return generateCommission(ref.seed, ref.level, { ...(ref.daily ? { daily: ref.daily } : {}), ...(ref.quick ? { quick: true as const } : {}) });
}

/**
 * The commission a house's stored ref stands for: the brief it stored, never
 * regenerated (tuning the generator must not change a saved client). Only a
 * ref with no brief, which the schema fills in on load, is generated.
 */
export function commissionFromRef(ref: CommissionRef): Commission {
  if (!ref.brief) {
    const commission = regenerate(ref);
    return ref.practice ? { ...commission, practice: true } : commission;
  }
  return {
    id: ref.id,
    seed: ref.seed,
    level: ref.level,
    ...ref.brief,
    ...(ref.daily !== undefined ? { daily: ref.daily } : {}),
    ...(ref.quick ? { quick: true as const } : {}),
    ...(ref.practice ? { practice: true as const } : {}),
  };
}

/** The ref a house stores for a commission started at `startedAt` (ms since the epoch). */
export function commissionRef(commission: Commission, startedAt: number): CommissionRef {
  return {
    id: commission.id,
    seed: commission.seed,
    level: commission.level,
    ...(commission.daily !== undefined ? { daily: commission.daily } : {}),
    ...(commission.quick ? { quick: true as const } : {}),
    ...(commission.practice && commission.daily !== undefined ? { practice: true as const } : {}),
    startedAt,
    brief: commissionBrief(commission),
  };
}

/** The commission a house is played under, or null. */
export function houseCommission(layout: Pick<RoomLayout, 'commission'>): Commission | null {
  return layout.commission ? commissionFromRef(layout.commission) : null;
}

// --- The house it starts from ---------------------------------------------------

const NEIGHBOURS: Partial<Record<LotKind, NeighbourSpec>> = {
  // A terrace: party walls both sides, the row running on.
  narrow: { west: true, east: true, street: true },
  // The end of a row: one neighbour to the east, nothing to the west
  // (`street` would run the row on along both sides).
  corner: { east: true },
};

/** How far the sloping lot's garden falls behind the house, metres. */
export const SLOPE_DROP = 1.2;

/** The English name a commission's house is saved under: "House for Ada & Ben". */
export function commissionHouseName(commission: Commission): string {
  return houseNameEnglish(commission.residents, commission.quick === true);
}

/**
 * The empty house a commission starts from: its lot, its storeys, its funds
 * with the hard budget on, and its ref. Built as `challengeLayout` builds a
 * brief's (#909).
 */
export function commissionLayout(commission: Commission, startedAt: number): RoomLayout {
  const { lot } = commission;
  const floors: FloorLayout[] = Array.from({ length: lot.floors }, (_, index) =>
    index === 0
      ? { ...INITIAL_GROUND_FLOOR, items: [] }
      : { id: `floor-${index + 1}`, name: `Floor ${index + 1}`, floorColor: INITIAL_GROUND_FLOOR.floorColor, items: [] }
  );
  const neighbours = NEIGHBOURS[lot.kind];
  return {
    name: commissionHouseName(commission),
    width: lot.width,
    height: lot.depth,
    floors,
    roof: DEFAULT_ROOF,
    floorPlanOpacity: 0.5,
    floorPlanFitMode: 'stretch',
    ...(neighbours ? { neighbours: { ...neighbours, seed: commission.seed & 0x7fffffff } } : {}),
    ...(lot.kind === 'sloped' ? { terrain: { frontY: 0, backY: -SLOPE_DROP } } : {}),
    budget: { writeOff: 0, amount: commission.budget },
    commission: commissionRef(commission, startedAt),
  };
}

/** Whether `layout` is a commission's lot as it started, nothing done on it yet (as `isUntouchedChallengeLot`). */
export function isUntouchedCommissionLot(layout: RoomLayout): boolean {
  if (!layout.commission) return false;
  const { id: _id, ...content } = layout;
  return canonicalJson(content) === canonicalJson(commissionLayout(commissionFromRef(layout.commission), layout.commission.startedAt));
}

/**
 * Why the house no longer keeps to its commission's terms, or null when it
 * does: the hard budget on, the client's funds, spent within them, the lot
 * as given. As `briefTermsBroken` (#909).
 */
export function commissionTermsBroken(layout: RoomLayout, commission: Commission): string | null {
  if (!isHardBudgetOn(layout)) return t('game.termsBudgetOff');
  if (budgetOf(layout) > commission.budget) return t('game.termsFundsRaised', { amount: formatMoney(commission.budget) });
  const remaining = budgetRemaining(layout) ?? 0;
  if (remaining < 0) return t('game.termsOverspent', { amount: formatMoney(-remaining) });
  if (layout.width !== commission.lot.width || layout.height !== commission.lot.depth) return t('game.termsLotResized');
  if (layout.floors.length < commission.lot.floors) return t('careerOffers.termsFewerStoreys', { count: commission.lot.floors });
  return null;
}

// --- Loading ------------------------------------------------------------------

const REF_KEYS = new Set(['id', 'seed', 'level', 'daily', 'quick', 'practice', 'startedAt', 'brief']);
const BRIEF_KEYS = new Set(['householdKey', 'residents', 'lot', 'budget', 'fee', 'wishes']);
const RESIDENT_KEYS = new Set(['id', 'nameKey', 'age', 'traits']);
const LOT_KEYS = new Set(['kind', 'width', 'depth', 'floors']);
const TRAITS: readonly ResidentTrait[] = ['cook', 'worksFromHome', 'avoidsStairs', 'child', 'hostsDinners', 'gardener', 'bookworm', 'nightOwl', 'earlyRiser', 'musician'];
const LOT_KINDS: readonly LotKind[] = ['starter', 'narrow', 'corner', 'sloped', 'wideGarden'];
/** Caps on a stored brief, well past anything the generator makes. */
const MAX_RESIDENTS = 8;
const MAX_WISHES = 8;
const MAX_TRAITS = 4;
const KEY_TEXT = /^[A-Za-z][A-Za-z0-9-]{0,31}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function onlyKeys(value: Record<string, unknown>, keys: ReadonlySet<string>): boolean {
  return Object.keys(value).every((key) => keys.has(key));
}

function wholeIn(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function repairResident(value: unknown, index: number): Resident | undefined {
  if (!isRecord(value)) return undefined;
  const { id, nameKey, age, traits } = value;
  if (typeof nameKey !== 'string' || !KEY_TEXT.test(nameKey) || !wholeIn(age, 0, 120) || !Array.isArray(traits)) return undefined;
  const known = [...new Set(traits.filter((trait): trait is ResidentTrait => typeof trait === 'string' && (TRAITS as readonly string[]).includes(trait)))].slice(0, MAX_TRAITS);
  const cleanId = typeof id === 'string' && /^r\d{1,2}$/.test(id) ? id : `r${index}`;
  const clean = cleanId === id && known.length === traits.length && onlyKeys(value, RESIDENT_KEYS);
  return clean ? (value as unknown as Resident) : { id: cleanId, nameKey, age, traits: known };
}

function repairLot(value: unknown): LotSpec | undefined {
  if (!isRecord(value)) return undefined;
  const { kind, width, depth, floors } = value;
  if (typeof kind !== 'string' || !(LOT_KINDS as readonly string[]).includes(kind)) return undefined;
  const size = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 2 && n <= MAX_ROOM_DIMENSION;
  if (!size(width) || !size(depth) || !wholeIn(floors, 1, MAX_FLOORS)) return undefined;
  return onlyKeys(value, LOT_KEYS) ? (value as unknown as LotSpec) : { kind: kind as LotKind, width, depth, floors };
}

/**
 * A stored brief, checked against the level it was offered at: known
 * household and lot kinds, 1–8 residents with sane ages and known traits,
 * known wishes (unknown ones and repeats dropped, at most 8), and at least
 * the level's wish count unless it is the quick job. The funds may be at
 * most twice the most the level can generate (`budgetCeiling`); the fee is
 * always worked out from them (`feeFor`), never trusted from the save.
 * Undefined when it can't be trusted (the caller generates the brief
 * again); returns `value` itself when it is already clean.
 */
export function repairBrief(value: unknown, level: number, quick = false): CommissionBrief | undefined {
  if (!isRecord(value)) return undefined;
  const feeLevel = quick ? 1 : normalLevel(level);
  const { householdKey, residents, lot, budget, fee, wishes } = value;
  if (typeof householdKey !== 'string' || !isHouseholdKey(householdKey)) return undefined;
  if (!Array.isArray(residents) || residents.length < 1 || residents.length > MAX_RESIDENTS) return undefined;
  if (!wholeIn(budget, 100, 2 * budgetCeiling(feeLevel)) || !Array.isArray(wishes) || wishes.length > MAX_WISHES * 2) return undefined;
  const people = residents.map(repairResident);
  if (people.some((person) => person === undefined)) return undefined;
  const cleanLot = repairLot(lot);
  if (!cleanLot) return undefined;
  const known = [...new Set(wishes.filter((wish): wish is WishId => typeof wish === 'string' && (WISH_IDS as readonly string[]).includes(wish)))].slice(0, MAX_WISHES);
  if (!quick && known.length < Math.min(5, levelSpec(feeLevel).wishes)) return undefined;
  const cleanFee = feeFor(budget, feeLevel);
  const clean = onlyKeys(value, BRIEF_KEYS) && cleanLot === lot && people.every((person, i) => person === residents[i]) && known.length === wishes.length && fee === cleanFee;
  if (clean) return value as unknown as CommissionBrief;
  return { householdKey, residents: people as Resident[], lot: cleanLot, budget, fee: cleanFee, wishes: known };
}

/**
 * The commission field as loaded from a save or a file. It REPAIRS, never
 * refuses (see lib/schema.ts): a ref whose id doesn't fit its seed, level
 * and kind is dropped, and the house loads as a free build. A daily ref must
 * name a real date with that date's seed; a quick job is level 1; a level
 * past the table is brought down to the top one. A stored brief is checked
 * (`repairBrief`); a ref without a usable one gets its brief generated, once,
 * here. Returns `value` itself when it is already clean.
 */
export function repairCommission(value: unknown): CommissionRef | undefined {
  if (!isRecord(value)) return undefined;
  const { id, seed, level, daily, quick, practice, startedAt, brief } = value;
  if (typeof id !== 'string' || !wholeIn(seed, 0, 0xffffffff) || !wholeIn(level, 1, 1000)) return undefined;
  if (daily !== undefined && (typeof daily !== 'string' || !isCalendarDate(daily) || seed !== dailySeed(daily))) return undefined;
  if (quick !== undefined && quick !== true) return undefined;
  const options: CommissionOptions = { ...(typeof daily === 'string' ? { daily } : {}), ...(quick === true ? { quick: true as const } : {}) };
  // A quick job is level 1; any other level past the table plays as the top one.
  const cleanLevel = quick === true ? 1 : normalLevel(level);
  const cleanId = commissionId(seed, cleanLevel, options);
  if (id !== cleanId && id !== commissionId(seed, level, options) && id !== `c-${seed}-${level}`) return undefined;
  const start = typeof startedAt === 'number' && Number.isFinite(startedAt) && startedAt >= 0 ? startedAt : 0;
  const cleanBrief = brief === undefined ? undefined : repairBrief(brief, cleanLevel, quick === true);
  // A practice run is a daily brief's; anything else drops the flag (the run is then paid as usual, once).
  const cleanPractice = practice === true && typeof daily === 'string';
  const clean =
    id === cleanId && level === cleanLevel && start === startedAt && cleanBrief !== undefined && cleanBrief === brief && (practice === undefined || cleanPractice) && onlyKeys(value, REF_KEYS);
  if (clean) return value as unknown as CommissionRef;
  const base = { id: cleanId, seed, level: cleanLevel, ...options, ...(cleanPractice ? { practice: true as const } : {}), startedAt: start };
  return { ...base, brief: cleanBrief ?? commissionBrief(regenerate(base)) };
}
