/**
 * The wishes' data (#1022): which furniture counts as what, the numbers the
 * wishes ask for, which trait asks for which, and what meeting each takes
 * (`wishShopping`), which the commission generator prices its budget from.
 * Apart from the checks (`./wishes.ts`), so the generator, which the schema
 * needs to repair a stored brief, carries none of them; `./wishes.ts`
 * re-exports all of it.
 */
import { buildingArea } from '../footprint';
import type { RoomLayout } from '../types';
import type { Commission, ResidentTrait, WishId } from './types';

// --- What counts as what -------------------------------------------------

export const FRIDGES: readonly string[] = ['fridge', 'american-fridge'];
export const COOKERS: readonly string[] = ['stove', 'oven-tower'];
/** Worktop runs: their width is the worktop they give. */
export const WORKTOPS: readonly string[] = ['counter', 'kitchen-sink', 'kitchen-island', 'corner-counter'];
export const DESKS: readonly string[] = ['desk'];
export const DESK_SEATS: readonly string[] = ['chair', 'office-chair', 'dining-chair'];
export const BEDS: readonly string[] = ['bed', 'single-bed', 'bunk-bed', 'cot', 'day-bed', 'wall-bed'];
/** Children's beds, two to a shared room; a bunk bed is a shared room on its own. */
export const KID_BEDS: readonly string[] = ['single-bed', 'cot', 'day-bed'];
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
/** How far from a desk's or a table's edge its chair may stand. */
export const SEAT_REACH = 0.8;
/** Two children's beds share a room only this close (centres), and in the same room. */
export const SHARED_BEDS_REACH = 3.2;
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

/** The items standing inside the walls (the footprint, less a cut corner): an indoor wish ignores the garden. */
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

function assertNever(value: never): never {
  throw new Error(`Unknown wish: ${JSON.stringify(value)}`);
}
