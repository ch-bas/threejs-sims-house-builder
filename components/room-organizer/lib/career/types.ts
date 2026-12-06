/**
 * Architect career (#1022–#1030, #1036): the shared shapes every career
 * module and panel agrees on. Pure types, no logic.
 *
 * Data rules: a commission's house is an ordinary saved house carrying
 * `layout.commission` (a `CommissionRef`, schema-checked). The career itself
 * (money, reputation, history) is its own validated storage record, never
 * part of a house, and is carried by backups. Free build never reads or
 * writes career data. Nothing here is translated text: names shown to the
 * player come from the dictionaries at render time.
 */

/** Which app the player chose (#1036). Existing players with a house start in 'home'. */
export type AppMode = 'home' | 'game';

/** What a resident is like; drives wishes, reactions and the move-in day. */
export type ResidentTrait =
  | 'cook'
  | 'worksFromHome'
  | 'avoidsStairs'
  | 'child'
  | 'hostsDinners'
  | 'gardener'
  | 'bookworm'
  | 'nightOwl'
  | 'earlyRiser'
  | 'musician';

export interface Resident {
  /** Stable within the commission: `r0`, `r1`, … */
  readonly id: string;
  /** A first-name key from the career name pool (translated at render). */
  readonly nameKey: string;
  readonly age: number;
  readonly traits: readonly ResidentTrait[];
}

/** A client's wish: each is a testable predicate over the house (lib/career/wishes.ts). */
export type WishId =
  | 'kitchenWithWorktop'
  | 'homeOffice'
  | 'noStairsNeeded'
  | 'kidsShareBedroom'
  | 'tableSeatsEveryone'
  | 'gardenSeat'
  | 'bathroomEveryFloor'
  | 'bedroomAwayFromLiving'
  | 'readingCorner'
  | 'musicCorner'
  | 'brightRooms'
  | 'underBudget';

/** The lot a commission comes with (#1026 unlocks the harder ones). */
export type LotKind = 'starter' | 'narrow' | 'corner' | 'sloped' | 'wideGarden';

export interface LotSpec {
  readonly kind: LotKind;
  /** House footprint the shell starts with, metres. */
  readonly width: number;
  readonly depth: number;
  /** Storeys the shell starts with. */
  readonly floors: number;
}

/** A commission offered to the player (#1022): fully determined by its seed and level. */
export interface Commission {
  /** `c-<seed>-<level>`, or `daily-YYYY-MM-DD` for the daily brief (#1027). */
  readonly id: string;
  readonly seed: number;
  /** Reputation level it was generated for; harder briefs at higher levels. */
  readonly level: number;
  /** Household name key (translated at render) and its residents. */
  readonly householdKey: string;
  readonly residents: readonly Resident[];
  readonly lot: LotSpec;
  /** Funds the client pays for the build, with the hard budget on. */
  readonly budget: number;
  /** The architect's fee before stars (#1025). */
  readonly fee: number;
  readonly wishes: readonly WishId[];
  /** Set for the daily brief: the date it belongs to (local, YYYY-MM-DD). */
  readonly daily?: string;
  /** Set for the quick first job (#1029). */
  readonly quick?: true;
  /**
   * Set for a daily brief played again after its hand-over (#1027): a
   * practice run, never paid and never in the career (history, streak).
   */
  readonly practice?: true;
}

/**
 * The client's brief as generated (#1022): who, the lot, the money and the
 * wishes. A house stores it whole, so tuning the generator never turns a
 * saved commission into another client.
 */
export interface CommissionBrief {
  readonly householdKey: string;
  readonly residents: readonly Resident[];
  readonly lot: LotSpec;
  readonly budget: number;
  readonly fee: number;
  readonly wishes: readonly WishId[];
}

/**
 * What a commission house stores about its brief (`RoomLayout.commission`):
 * its id, seed and level (for display and the history), when it began, and
 * the brief itself. A ref without a brief (none was ever saved) is
 * regenerated once from seed + level + kind on load.
 */
export interface CommissionRef {
  readonly id: string;
  readonly seed: number;
  readonly level: number;
  readonly daily?: string;
  readonly quick?: true;
  /** A daily brief's practice run (`Commission.practice`): daily refs only. */
  readonly practice?: true;
  /** ms since the epoch. */
  readonly startedAt: number;
  /** The brief as it was offered (added by the commissions track; always present after a load). */
  readonly brief?: CommissionBrief;
}

export interface WishResult {
  readonly id: WishId;
  readonly met: boolean;
}

/** A finding about the house, from the critic (#1024) or the move-in day (#1023). */
export interface HouseFinding {
  /** Message key suffix in the `career` namespace, e.g. 'longWalkToToilet'. */
  readonly kind: string;
  readonly tone: 'good' | 'bad';
  /** How much it moves the rating, signed; 0 for flavour. */
  readonly weight: number;
  /** Slots for the message ({resident}, {room}, {metres}…): plain values, never translated text. */
  readonly params: Readonly<Record<string, string | number>>;
  /** The resident who says it, if any. */
  readonly residentId?: string;
  /** Item ids it is about, to highlight. */
  readonly itemIds?: readonly string[];
}

/** One event of the simulated day, for the reveal and the live voice lines. */
export interface MoveInEvent {
  /** In-game hour, 7–23 (fractional). */
  readonly hour: number;
  readonly residentId: string;
  readonly what: 'woke' | 'ate' | 'ateStanding' | 'washed' | 'queued' | 'worked' | 'played' | 'rested' | 'slept' | 'wentOutside' | 'said';
  /** For 'said': the finding it voices. */
  readonly finding?: HouseFinding;
  readonly itemId?: string;
}

/** The outcome of handing a house over (#1023). Deterministic for (layout, commission). */
export interface MoveInResult {
  readonly stars: 1 | 2 | 3;
  /** 0–100 behind the stars. */
  readonly score: number;
  readonly wishes: readonly WishResult[];
  /** Best and worst points, most important first; the card shows the top few. */
  readonly findings: readonly HouseFinding[];
  readonly events: readonly MoveInEvent[];
  /** Funds the build left unspent. */
  readonly leftover: number;
  /**
   * The house can't be lived in (no way in, no toilet, nothing to cook or
   * wash with, a storey out of reach): the clients refuse it, nothing is
   * paid, fee or bonus, stars stay at one and it costs the 1-star
   * reputation (#1023, #1025).
   */
  readonly dealbreaker?: true;
}

/** A finished commission in the career history (#1025). */
export interface FinishedCommission {
  readonly ref: CommissionRef;
  readonly stars: 1 | 2 | 3;
  readonly score: number;
  /** Money paid: fee scaled by stars, plus the leftover bonus. */
  readonly paid: number;
  readonly reputationDelta: number;
  /** The saved house (library entry id) it produced. */
  readonly libraryId: string;
  /**
   * The id of the house handed over (`RoomLayout.id`, K4 addition): a library
   * slot is a name slug and can later hold another house, so a row opens its
   * slot only while the house there is still this one.
   */
  readonly houseId?: string;
  readonly finishedAt: number;
}

/** The career save (#1025): its own validated storage record. */
export interface CareerState {
  readonly version: 1;
  readonly money: number;
  readonly reputation: number;
  readonly history: readonly FinishedCommission[];
  /** Daily brief streak (#1027). */
  readonly daily?: { readonly lastDate: string; readonly streak: number };
  /** How often the offer set of `seed` was re-rolled (#1133, #1137): the first is free, the rest cost money. */
  readonly offers?: { readonly seed: number; readonly round: number };
}

/** What a reputation level opens (#1026). */
export interface CareerLevel {
  readonly level: number;
  /** Reputation needed to reach it. */
  readonly reputation: number;
  readonly lots: readonly LotKind[];
  /** Highest catalogue tier usable. */
  readonly catalogueTier: number;
  readonly maxFloors: number;
  /** Wishes per commission at this level. */
  readonly wishes: number;
}
