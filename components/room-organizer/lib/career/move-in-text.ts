/**
 * The words for the move-in day (#1023, #1024): a finding's reason on the
 * rating card, the line a resident says when it meets one, and the wishes'
 * names, all from the `careerMoveIn` namespace in the language shown. The
 * finding keeps plain values; they are put into words here, at render
 * time: lengths through `formatMetres`, items by their catalogue name,
 * residents by the name the caller gives (K2's name pool).
 */

import { FURNITURE_CATALOG } from '../constants';
import { formatMetres, formatNumber } from '../format';
import { t, type MessageId } from '../i18n';
import { catalogueName } from '../i18n/names';
import { unlockList, unlocksAt } from './unlocks';
import type { CriticKind } from './critic';
import type { DayKind } from './move-in';
import type { HouseFinding, Resident, WishId } from './types';

type Kind = CriticKind | DayKind;

/** Each kind's reason on the card. */
const REASONS = {
  longWalkToToilet: 'careerMoveIn.longWalkToToilet',
  toiletNearBeds: 'careerMoveIn.toiletNearBeds',
  kitchenFarFromTable: 'careerMoveIn.kitchenFarFromTable',
  kitchenNearTable: 'careerMoveIn.kitchenNearTable',
  seatFacesTv: 'careerMoveIn.seatFacesTv',
  tvNoSeat: 'careerMoveIn.tvNoSeat',
  worktopShort: 'careerMoveIn.worktopShort',
  worktopGenerous: 'careerMoveIn.worktopGenerous',
  darkRoom: 'careerMoveIn.darkRoom',
  brightRoom: 'careerMoveIn.brightRoom',
  bedroomOffLiving: 'careerMoveIn.bedroomOffLiving',
  privateBedrooms: 'careerMoveIn.privateBedrooms',
  bathroomOffLiving: 'careerMoveIn.bathroomOffLiving',
  doorsClash: 'careerMoveIn.doorsClash',
  doorBlocked: 'careerMoveIn.doorBlocked',
  deadEndCorridor: 'careerMoveIn.deadEndCorridor',
  crampedRoom: 'careerMoveIn.crampedRoom',
  unreachableSpot: 'careerMoveIn.unreachableSpot',
  storeyCutOff: 'careerMoveIn.storeyCutOff',
  noToiletOnFloor: 'careerMoveIn.noToiletOnFloor',
  noTable: 'careerMoveIn.noTable',
  tableTooSmall: 'careerMoveIn.tableTooSmall',
  tableSeatsEveryone: 'careerMoveIn.tableSeatsEveryone',
  noToilet: 'careerMoveIn.noToilet',
  openToilet: 'careerMoveIn.openToilet',
  noFrontDoor: 'careerMoveIn.noFrontDoor',
  bedInOpenSpace: 'careerMoveIn.bedInOpenSpace',
  ateAtTable: 'careerMoveIn.ateAtTable',
  // Means over the days lived (#1137): said per day.
  ateStanding: 'fixCareerA.ateStandingPerDay',
  queuedBathroom: 'careerMoveIn.queuedBathroom',
  noBathroomQueue: 'careerMoveIn.noBathroomQueue',
  longTrip: 'careerMoveIn.longTrip',
  everyoneHasBed: 'careerMoveIn.everyoneHasBed',
  sleptOnSofa: 'careerMoveIn.sleptOnSofa',
  sleptOnFloor: 'careerMoveIn.sleptOnFloor',
  couldNotEat: 'careerMoveIn.couldNotEat',
  couldNotWash: 'careerMoveIn.couldNotWash',
  nothingToDo: 'careerMoveIn.nothingToDo',
  stairsForAvoider: 'fixCareerA.stairsForAvoiderPerDay',
  enjoyedGarden: 'careerMoveIn.enjoyedGarden',
  noGarden: 'careerMoveIn.noGarden',
  workedAtDesk: 'careerMoveIn.workedAtDesk',
  noDesk: 'careerMoveIn.noDesk',
  kidsPlayed: 'careerMoveIn.kidsPlayed',
} as const satisfies Record<Kind, MessageId>;

/** What a resident says on meeting a finding (#1024); the others are only reasons. */
const LINES = {
  longWalkToToilet: 'careerMoveIn.longWalkToToiletSay',
  toiletNearBeds: 'careerMoveIn.toiletNearBedsSay',
  kitchenFarFromTable: 'careerMoveIn.kitchenFarFromTableSay',
  kitchenNearTable: 'careerMoveIn.kitchenNearTableSay',
  seatFacesTv: 'careerMoveIn.seatFacesTvSay',
  tvNoSeat: 'careerMoveIn.tvNoSeatSay',
  worktopShort: 'careerMoveIn.worktopShortSay',
  worktopGenerous: 'careerMoveIn.worktopGenerousSay',
  darkRoom: 'careerMoveIn.darkRoomSay',
  brightRoom: 'careerMoveIn.brightRoomSay',
  bedroomOffLiving: 'careerMoveIn.bedroomOffLivingSay',
  privateBedrooms: 'careerMoveIn.privateBedroomsSay',
  bathroomOffLiving: 'careerMoveIn.bathroomOffLivingSay',
  doorsClash: 'careerMoveIn.doorsClashSay',
  doorBlocked: 'careerMoveIn.doorBlockedSay',
  deadEndCorridor: 'careerMoveIn.deadEndCorridorSay',
  crampedRoom: 'careerMoveIn.crampedRoomSay',
  unreachableSpot: 'careerMoveIn.unreachableSpotSay',
  storeyCutOff: 'careerMoveIn.storeyCutOffSay',
  noToiletOnFloor: 'careerMoveIn.noToiletOnFloorSay',
  noTable: 'careerMoveIn.noTableSay',
  tableTooSmall: 'careerMoveIn.tableTooSmallSay',
  tableSeatsEveryone: 'careerMoveIn.tableSeatsEveryoneSay',
  noToilet: 'careerMoveIn.noToiletSay',
  openToilet: 'careerMoveIn.openToiletSay',
  noFrontDoor: 'careerMoveIn.noFrontDoorSay',
  bedInOpenSpace: 'careerMoveIn.bedInOpenSpaceSay',
  ateStanding: 'careerMoveIn.ateStandingSay',
  queuedBathroom: 'careerMoveIn.queuedBathroomSay',
} as const satisfies Partial<Record<Kind, MessageId>>;

const WISHES = {
  kitchenWithWorktop: 'careerMoveIn.wishKitchenWithWorktop',
  homeOffice: 'careerMoveIn.wishHomeOffice',
  noStairsNeeded: 'careerMoveIn.wishNoStairsNeeded',
  kidsShareBedroom: 'careerMoveIn.wishKidsShareBedroom',
  tableSeatsEveryone: 'careerMoveIn.wishTableSeatsEveryone',
  gardenSeat: 'careerMoveIn.wishGardenSeat',
  bathroomEveryFloor: 'careerMoveIn.wishBathroomEveryFloor',
  bedroomAwayFromLiving: 'careerMoveIn.wishBedroomAwayFromLiving',
  readingCorner: 'careerMoveIn.wishReadingCorner',
  musicCorner: 'careerMoveIn.wishMusicCorner',
  brightRooms: 'careerMoveIn.wishBrightRooms',
  underBudget: 'careerMoveIn.wishUnderBudget',
} as const satisfies Record<WishId, MessageId>;

/** How a resident is named: the caller's name pool, or "Resident 2". */
export type ResidentNamer = (residentId: string) => string;

/** A namer for a commission's residents: `name` turns a resident into its shown name (K2's names). */
export function residentNamer(residents: readonly Resident[], name?: (resident: Resident) => string): ResidentNamer {
  return (id) => {
    const index = residents.findIndex((resident) => resident.id === id);
    const resident = residents[index];
    if (resident && name) return name(resident);
    return t('careerMoveIn.residentFallback', { n: index >= 0 ? index + 1 : 1 });
  };
}

function itemName(type: string): string {
  const entry = FURNITURE_CATALOG.find((item) => item.type === type);
  // As the catalogue names it: every language names it after a colon.
  return catalogueName(type, entry?.name ?? type);
}

/** A finding's params put into words. */
function words(finding: HouseFinding, nameOf: ResidentNamer): Record<string, string | number> {
  const params: Record<string, string | number> = { ...finding.params };
  if (typeof params.metres === 'number') params.metres = formatMetres(params.metres);
  if (typeof params.minutes === 'number') params.minutes = formatNumber(params.minutes);
  if (typeof params.item === 'string') params.item = itemName(params.item);
  if (finding.residentId) params.resident = nameOf(finding.residentId);
  return params;
}

function isKind(kind: string): kind is Kind {
  return Object.hasOwn(REASONS, kind);
}

/** The reason a finding gives on the rating card. */
export function findingText(finding: HouseFinding, nameOf: ResidentNamer): string {
  if (!isKind(finding.kind)) return finding.kind;
  return t(REASONS[finding.kind], words(finding, nameOf));
}

/** What a resident says about a finding (a 'said' event): its line, or else its reason. */
export function findingLine(finding: HouseFinding, nameOf: ResidentNamer): string {
  if (!isKind(finding.kind)) return finding.kind;
  const line = Object.hasOwn(LINES, finding.kind) ? LINES[finding.kind as keyof typeof LINES] : null;
  return line ? t(line, words(finding, nameOf)) : findingText(finding, nameOf);
}

/** "Ana: “This kitchen’s tiny!”": a line with who says it, for a speech bubble's label or a log. */
export function saidBy(finding: HouseFinding, nameOf: ResidentNamer): string {
  const line = findingLine(finding, nameOf);
  return finding.residentId ? t('careerMoveIn.saidBy', { resident: nameOf(finding.residentId), line }) : line;
}

export function wishLabel(id: WishId): string {
  return Object.hasOwn(WISHES, id) ? t(WISHES[id]) : id;
}

/**
 * What a level change says (#1136): a new level and what it opens, or a
 * level lost and what is locked again; null when the level stayed. A
 * hand-over moves reputation by less than any level's span, so by one
 * level at most.
 */
export function levelChangeText(levelBefore: number, levelAfter: number): string | null {
  if (levelAfter > levelBefore) {
    const opens = unlocksAt(levelAfter);
    return t('careerProgress.levelReached', { level: levelAfter, list: opens ? unlockList(opens) : '' });
  }
  if (levelAfter < levelBefore) {
    const lost = unlocksAt(levelBefore);
    return t('fixCareerA.levelLost', { level: levelAfter, next: levelBefore, list: lost ? unlockList(lost) : '' });
  }
  return null;
}
