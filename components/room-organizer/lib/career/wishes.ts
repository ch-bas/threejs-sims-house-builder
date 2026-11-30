/**
 * Clients' wishes (#1022): each WishId is a pure predicate over the house
 * and its commission, read from the furniture as it stands (types, places,
 * storeys, the money spent), so no wish needs zones drawn. Each check says
 * how far along it is (`have` of `need`), which the card turns into the
 * reason a wish isn't met yet. `wishShopping` lists what meeting a wish
 * takes, which the commission's budget is priced from: a brief must be
 * winnable inside its funds.
 */
import { budgetSpent } from '../budget';
import { buildingArea, isInsideBuilding } from '../footprint';
import { formatMetres, formatMoney, getDisplayUnit, type LengthUnit } from '../format';
import { t } from '../i18n';
import { residentName, traitLabel } from './names';
import type { FurnitureItem, RoomLayout, Vec2 } from '../types';
import type { Commission, Resident, ResidentTrait, WishId, WishResult } from './types';

// --- What counts as what -------------------------------------------------

export const FRIDGES: readonly string[] = ['fridge', 'american-fridge'];
export const COOKERS: readonly string[] = ['stove', 'oven-tower'];
/** Worktop runs: their width is the worktop they give. */
export const WORKTOPS: readonly string[] = ['counter', 'kitchen-sink', 'kitchen-island', 'corner-counter'];
export const DESKS: readonly string[] = ['desk'];
export const DESK_SEATS: readonly string[] = ['chair', 'office-chair', 'dining-chair'];
export const BEDS: readonly string[] = ['bed', 'single-bed', 'bunk-bed', 'cot', 'day-bed'];
export const TABLES: readonly string[] = ['dining-table', 'round-dining-table', 'farmhouse-table', 'table'];
/** Seats at a table, and how many each one seats. */
export const TABLE_SEATS: Readonly<Record<string, number>> = { chair: 1, 'dining-chair': 1, 'high-chair': 1, bench: 2, 'dining-bench': 2 };
export const GARDEN_SEATS: readonly string[] = ['garden-bench', 'picnic-table', 'sun-lounger', 'hammock', 'bench'];
export const TOILETS: readonly string[] = ['toilet'];
export const BASINS: readonly string[] = ['bathroom-sink', 'double-vanity'];
export const LIVING: readonly string[] = ['sofa', 'loveseat', 'corner-sofa', 'tv'];
export const SHELVES: readonly string[] = ['bookshelf', 'cube-shelving', 'ladder-shelf'];
export const READING_SEATS: readonly string[] = ['armchair', 'rocking-chair', 'recliner', 'chaise-longue', 'bean-bag'];
export const READING_LAMPS: readonly string[] = ['lamp', 'floor-lamp', 'arc-floor-lamp'];
export const MUSIC: readonly string[] = ['upright-piano', 'hifi-speakers'];
export const WINDOWS: readonly string[] = ['window'];

// --- The numbers the wishes ask for ---------------------------------------

/** Worktop a cook wants within reach of the cooker, metres. */
export const WORKTOP_LENGTH = 2.4;
/** How far from the cooker a worktop still counts, centre to centre. */
export const WORKTOP_REACH = 4;
/** How far from a desk's centre its chair may stand. */
export const DESK_SEAT_REACH = 1.2;
/** Two beds this close (centres) share a room. */
export const SHARED_BEDS_REACH = 3.2;
/** Beyond a table's half-length, how far a seat may stand and still be at it. */
export const TABLE_SEAT_REACH = 0.8;
/** Guests a dinner host wants room for, beyond the household. */
export const DINNER_GUESTS = 2;
/** Least distance (centres) between any bed and the sofa or TV. */
export const BED_AWAY_DISTANCE = 4;
/** A reading corner: the comfy seat within this of the shelf, and of the lamp. */
export const READING_REACH = 2;
/** Floor per window on a furnished storey, m². */
export const FLOOR_PER_WINDOW = 16;
/** The share of the funds a thrifty client lets the build spend. */
export const THRIFT_SHARE = 0.85;

// --- Which trait asks for which wish ---------------------------------------

/** The trait behind a wish, or null for a wish any client may have. */
export const WISH_TRAIT: Readonly<Record<WishId, ResidentTrait | null>> = {
  kitchenWithWorktop: 'cook',
  homeOffice: 'worksFromHome',
  noStairsNeeded: 'avoidsStairs',
  kidsShareBedroom: 'child',
  tableSeatsEveryone: 'hostsDinners',
  gardenSeat: 'gardener',
  bathroomEveryFloor: null,
  bedroomAwayFromLiving: 'nightOwl',
  readingCorner: 'bookworm',
  musicCorner: 'musician',
  brightRooms: 'earlyRiser',
  underBudget: null,
};

export const WISH_IDS = Object.keys(WISH_TRAIT) as WishId[];

/** The resident a wish is for (the first with its trait), or undefined for one the whole household shares. */
export function wishOwner(commission: Pick<Commission, 'residents'>, wish: WishId): Resident | undefined {
  const trait = WISH_TRAIT[wish];
  return trait === null ? undefined : commission.residents.find((resident) => resident.traits.includes(trait));
}

// --- The checks -------------------------------------------------------------

export interface WishCheck extends WishResult {
  /** How far along: worktop metres, seats, windows… what `need` counts. */
  readonly have: number;
  readonly need: number;
}

type Placed = FurnitureItem & { position: Vec2 };

function placed(items: readonly FurnitureItem[], types: readonly string[]): Placed[] {
  return items.filter((item): item is Placed => item.position !== undefined && types.includes(item.type));
}

function distance(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function result(id: WishId, have: number, need: number, met = have >= need): WishCheck {
  return { id, met, have, need };
}

/** Desks the home workers want: one each. */
export function deskCount(commission: Pick<Commission, 'residents'>): number {
  return Math.max(1, commission.residents.filter((resident) => resident.traits.includes('worksFromHome')).length);
}

/** Seats the table wants: everyone, plus guests when someone hosts dinners. */
export function seatCount(commission: Pick<Commission, 'residents'>): number {
  const host = commission.residents.some((resident) => resident.traits.includes('hostsDinners'));
  return commission.residents.length + (host ? DINNER_GUESTS : 0);
}

/** Windows each furnished storey wants on this footprint. */
export function windowCount(layout: Pick<RoomLayout, 'width' | 'height' | 'cutout'>): number {
  return Math.max(2, Math.ceil(buildingArea(layout) / FLOOR_PER_WINDOW));
}

/** Most the build may spend for a thrifty client. */
export function thriftLimit(commission: Pick<Commission, 'budget'>): number {
  return Math.floor(commission.budget * THRIFT_SHARE);
}

function kitchenWithWorktop(layout: RoomLayout): WishCheck {
  let best = 0;
  for (const floor of layout.floors) {
    if (placed(floor.items, FRIDGES).length === 0) continue;
    const worktops = placed(floor.items, WORKTOPS);
    for (const cooker of placed(floor.items, COOKERS)) {
      const length = worktops.filter((top) => distance(top.position, cooker.position) <= WORKTOP_REACH).reduce((sum, top) => sum + top.width, 0);
      best = Math.max(best, length);
    }
  }
  return result('kitchenWithWorktop', round2(best), WORKTOP_LENGTH, best >= WORKTOP_LENGTH - 1e-9);
}

function homeOffice(layout: RoomLayout, commission: Commission): WishCheck {
  let desks = 0;
  for (const floor of layout.floors) {
    const seats = placed(floor.items, DESK_SEATS);
    const used = new Set<string>();
    for (const desk of placed(floor.items, DESKS)) {
      // Each chair serves one desk.
      const seat = seats.find((candidate) => !used.has(candidate.id) && distance(candidate.position, desk.position) <= DESK_SEAT_REACH);
      if (!seat) continue;
      used.add(seat.id);
      desks += 1;
    }
  }
  return result('homeOffice', desks, deskCount(commission));
}

/** What the ground floor must hold for a resident who never climbs: one of each group. */
const GROUND_FLOOR_NEEDS: readonly (readonly string[])[] = [BEDS, TOILETS, BASINS, FRIDGES, COOKERS];

function noStairsNeeded(layout: RoomLayout): WishCheck {
  const ground = layout.floors[0]?.items ?? [];
  const have = GROUND_FLOOR_NEEDS.filter((group) => placed(ground, group).length > 0).length;
  return result('noStairsNeeded', have, GROUND_FLOOR_NEEDS.length);
}

function kidsShareBedroom(layout: RoomLayout): WishCheck {
  const shared = layout.floors.some((floor) => {
    const beds = placed(floor.items, BEDS);
    if (beds.some((bed) => bed.type === 'bunk-bed')) return true;
    return beds.some((a, i) => beds.some((b, j) => j > i && distance(a.position, b.position) <= SHARED_BEDS_REACH));
  });
  return result('kidsShareBedroom', shared ? 1 : 0, 1);
}

function tableSeatsEveryone(layout: RoomLayout, commission: Commission): WishCheck {
  let best = 0;
  const seatTypes = Object.keys(TABLE_SEATS);
  for (const floor of layout.floors) {
    const seats = placed(floor.items, seatTypes);
    for (const table of placed(floor.items, TABLES)) {
      const reach = Math.max(table.width, table.depth) / 2 + TABLE_SEAT_REACH;
      const count = seats.filter((seat) => distance(seat.position, table.position) <= reach).reduce((sum, seat) => sum + (TABLE_SEATS[seat.type] ?? 0), 0);
      best = Math.max(best, count);
    }
  }
  return result('tableSeatsEveryone', best, seatCount(commission));
}

function gardenSeat(layout: RoomLayout): WishCheck {
  const ground = layout.floors[0]?.items ?? [];
  const outside = placed(ground, GARDEN_SEATS).some((seat) => !isInsideBuilding(layout, seat.position.x, seat.position.z));
  return result('gardenSeat', outside ? 1 : 0, 1);
}

function bathroomEveryFloor(layout: RoomLayout): WishCheck {
  const have = layout.floors.filter((floor) => placed(floor.items, TOILETS).length > 0 && placed(floor.items, BASINS).length > 0).length;
  return result('bathroomEveryFloor', have, layout.floors.length);
}

function bedroomAwayFromLiving(layout: RoomLayout): WishCheck {
  let anyBed = false;
  let nearest = Infinity;
  for (const floor of layout.floors) {
    const beds = placed(floor.items, BEDS);
    anyBed ||= beds.length > 0;
    const living = placed(floor.items, LIVING);
    for (const bed of beds) for (const spot of living) nearest = Math.min(nearest, distance(bed.position, spot.position));
  }
  // No bed, no bedroom to keep quiet; a bed on a storey with no sofa is as far as it gets.
  if (!anyBed) return result('bedroomAwayFromLiving', 0, BED_AWAY_DISTANCE, false);
  const have = Number.isFinite(nearest) ? round2(nearest) : BED_AWAY_DISTANCE;
  return result('bedroomAwayFromLiving', have, BED_AWAY_DISTANCE, nearest >= BED_AWAY_DISTANCE);
}

function readingCorner(layout: RoomLayout): WishCheck {
  const corner = layout.floors.some((floor) => {
    const shelves = placed(floor.items, SHELVES);
    const lamps = placed(floor.items, READING_LAMPS);
    return placed(floor.items, READING_SEATS).some(
      (seat) =>
        shelves.some((shelf) => distance(shelf.position, seat.position) <= READING_REACH) &&
        lamps.some((lamp) => distance(lamp.position, seat.position) <= READING_REACH)
    );
  });
  return result('readingCorner', corner ? 1 : 0, 1);
}

function musicCorner(layout: RoomLayout): WishCheck {
  const music = layout.floors.some((floor) => placed(floor.items, MUSIC).length > 0);
  return result('musicCorner', music ? 1 : 0, 1);
}

/** Items that make a storey furnished: anything but doors, windows, stairs and the like. */
function furnished(items: readonly FurnitureItem[]): boolean {
  return items.some((item) => item.category !== 'structure' && item.category !== 'people' && item.category !== 'outdoor');
}

function brightRooms(layout: RoomLayout): WishCheck {
  const need = windowCount(layout);
  const storeys = layout.floors.filter((floor) => furnished(floor.items));
  if (storeys.length === 0) return result('brightRooms', 0, need, false);
  const have = Math.min(...storeys.map((floor) => placed(floor.items, WINDOWS).length));
  return result('brightRooms', have, need);
}

function underBudget(layout: RoomLayout, commission: Commission): WishCheck {
  const spent = budgetSpent(layout);
  const limit = thriftLimit(commission);
  return result('underBudget', spent, limit, spent <= limit);
}

/** Whether the house meets one wish now, and how far along it is. Pure. */
export function checkWish(id: WishId, layout: RoomLayout, commission: Commission): WishCheck {
  switch (id) {
    case 'kitchenWithWorktop':
      return kitchenWithWorktop(layout);
    case 'homeOffice':
      return homeOffice(layout, commission);
    case 'noStairsNeeded':
      return noStairsNeeded(layout);
    case 'kidsShareBedroom':
      return kidsShareBedroom(layout);
    case 'tableSeatsEveryone':
      return tableSeatsEveryone(layout, commission);
    case 'gardenSeat':
      return gardenSeat(layout);
    case 'bathroomEveryFloor':
      return bathroomEveryFloor(layout);
    case 'bedroomAwayFromLiving':
      return bedroomAwayFromLiving(layout);
    case 'readingCorner':
      return readingCorner(layout);
    case 'musicCorner':
      return musicCorner(layout);
    case 'brightRooms':
      return brightRooms(layout);
    case 'underBudget':
      return underBudget(layout, commission);
    default:
      return assertNever(id);
  }
}

/** Every wish of the commission, checked against the house, in the commission's order. */
export function checkWishes(layout: RoomLayout, commission: Commission): WishCheck[] {
  return commission.wishes.map((id) => checkWish(id, layout, commission));
}

/** The plain results the move-in day and the rating read (#1023). */
export function wishResults(layout: RoomLayout, commission: Commission): WishResult[] {
  return checkWishes(layout, commission).map(({ id, met }) => ({ id, met }));
}

// --- What meeting a wish takes -------------------------------------------

/** `count` of any one type out of `types`. */
export interface ShoppingLine {
  readonly types: readonly string[];
  readonly count: number;
}

/**
 * What a wish needs bought beyond the household's basics (`basicShopping`
 * in commissions.ts), for pricing the budget: the cheapest way to meet it.
 * `floors` and `windows` come from the lot.
 */
export function wishShopping(id: WishId, commission: Pick<Commission, 'residents' | 'lot'>, windows: number): readonly ShoppingLine[] {
  switch (id) {
    case 'kitchenWithWorktop':
      // The basics give one counter and the sink (2.1 m): another counter makes 3.3 m.
      return [{ types: WORKTOPS, count: 1 }];
    case 'homeOffice':
      return [
        { types: DESKS, count: deskCount(commission) },
        { types: DESK_SEATS, count: deskCount(commission) },
      ];
    case 'noStairsNeeded':
    case 'kidsShareBedroom':
    case 'bedroomAwayFromLiving':
    case 'underBudget':
      // Where things stand, not what is bought; the basics hold enough beds,
      // and the budget's slack keeps the spend under the thrift limit.
      return [];
    case 'tableSeatsEveryone':
      return [{ types: Object.keys(TABLE_SEATS), count: seatCount(commission) - commission.residents.length }];
    case 'gardenSeat':
      return [{ types: GARDEN_SEATS, count: 1 }];
    case 'bathroomEveryFloor':
      return [
        { types: TOILETS, count: commission.lot.floors - 1 },
        { types: BASINS, count: commission.lot.floors - 1 },
      ];
    case 'readingCorner':
      return [
        { types: SHELVES, count: 1 },
        { types: READING_SEATS, count: 1 },
        { types: READING_LAMPS, count: 1 },
      ];
    case 'musicCorner':
      return [{ types: MUSIC, count: 1 }];
    case 'brightRooms':
      // The basics give two windows on the ground floor.
      return [{ types: WINDOWS, count: Math.max(0, windows * commission.lot.floors - 2) }];
    default:
      return assertNever(id);
  }
}

// --- Text ------------------------------------------------------------------

/** What a wish asks for, in the language and unit shown. */
export function wishLabel(id: WishId, commission: Commission, layout: Pick<RoomLayout, 'width' | 'height' | 'cutout'>, unit: LengthUnit = getDisplayUnit()): string {
  switch (id) {
    case 'kitchenWithWorktop':
      return t('careerClients.wishKitchenWithWorktop', { length: formatMetres(WORKTOP_LENGTH, 1, unit) });
    case 'homeOffice':
      return t('careerClients.wishHomeOffice', { count: deskCount(commission) });
    case 'noStairsNeeded':
      return t('careerClients.wishNoStairsNeeded');
    case 'kidsShareBedroom':
      return t('careerClients.wishKidsShareBedroom');
    case 'tableSeatsEveryone':
      return t('careerClients.wishTableSeatsEveryone', { count: seatCount(commission) });
    case 'gardenSeat':
      return t('careerClients.wishGardenSeat');
    case 'bathroomEveryFloor':
      return t('careerClients.wishBathroomEveryFloor');
    case 'bedroomAwayFromLiving':
      return t('careerClients.wishBedroomAwayFromLiving', { length: formatMetres(BED_AWAY_DISTANCE, 0, unit) });
    case 'readingCorner':
      return t('careerClients.wishReadingCorner');
    case 'musicCorner':
      return t('careerClients.wishMusicCorner');
    case 'brightRooms':
      return t('careerClients.wishBrightRooms', { count: windowCount(layout) });
    case 'underBudget':
      return t('careerClients.wishUnderBudget', { amount: formatMoney(thriftLimit(commission)) });
    default:
      return assertNever(id);
  }
}

/** Why a wish isn't met yet, in the language and unit shown; null once it is. */
export function wishReason(check: WishCheck, unit: LengthUnit = getDisplayUnit()): string | null {
  if (check.met) return null;
  const { have, need } = check;
  switch (check.id) {
    case 'kitchenWithWorktop':
      return t('careerClients.wishKitchenWithWorktopUnmet', { have: formatMetres(have, 1, unit) });
    case 'homeOffice':
      return t('careerClients.wishHomeOfficeUnmet', { have, need });
    case 'noStairsNeeded':
      return t('careerClients.wishNoStairsNeededUnmet', { have, need });
    case 'kidsShareBedroom':
      return t('careerClients.wishKidsShareBedroomUnmet');
    case 'tableSeatsEveryone':
      return t('careerClients.wishTableSeatsEveryoneUnmet', { have, need });
    case 'gardenSeat':
      return t('careerClients.wishGardenSeatUnmet');
    case 'bathroomEveryFloor':
      return t('careerClients.wishBathroomEveryFloorUnmet', { have, need });
    case 'bedroomAwayFromLiving':
      return t('careerClients.wishBedroomAwayFromLivingUnmet', { have: formatMetres(have, 1, unit) });
    case 'readingCorner':
      return t('careerClients.wishReadingCornerUnmet');
    case 'musicCorner':
      return t('careerClients.wishMusicCornerUnmet');
    case 'brightRooms':
      return t('careerClients.wishBrightRoomsUnmet', { have, need });
    case 'underBudget':
      return t('careerClients.wishUnderBudgetUnmet', { have: formatMoney(have), need: formatMoney(need) });
    default:
      return assertNever(check.id);
  }
}

/** "Ada: Loves cooking": who a wish is for, or null for one the household shares. */
export function wishForLine(commission: Commission, id: WishId): string | null {
  const owner = wishOwner(commission, id);
  const trait = WISH_TRAIT[id];
  if (!owner || trait === null) return null;
  return t('careerClients.wishFor', { name: residentName(owner.nameKey), trait: traitLabel(trait) });
}

function assertNever(value: never): never {
  throw new Error(`Unknown wish: ${JSON.stringify(value)}`);
}
