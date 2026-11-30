import { fill, plural } from '../core';
import type { MessageParams, Translation } from '../core';
import type { careerMoveIn as en } from '../en/career-move-in';

/** Room types in a sentence (lib/room-score RoomType). */
const ROOMS: Readonly<Record<string, string>> = {
  bathroom: 'bathroom',
  kitchen: 'kitchen',
  bedroom: 'bedroom',
  living: 'living room',
  dining: 'dining room',
  study: 'study',
};

const room = (p: MessageParams): string => ROOMS[String(p.room)] ?? String(p.room);

/**
 * The move-in day and the house critic (#1023, #1024): each finding's reason
 * on the rating card (`<kind>`), the line a resident says when it meets it
 * (`<kind>Say`), the card itself and the wishes' names. Slots: {resident}
 * a name, {metres} a formatted length, {item} an item's name, {room} a room
 * type, {count}/{minutes}/{seats}/{people} numbers.
 */
// Placeholder: the English text until it is translated.
export const careerMoveIn: Translation<typeof en> = {
  // The critic's findings.
  longWalkToToilet: 'A {metres} walk from a bed to the toilet',
  longWalkToToiletSay: 'Such a long way to the toilet at night!',
  toiletNearBeds: 'The toilet is close to every bed',
  toiletNearBedsSay: 'Handy, the loo is right here.',
  kitchenFarFromTable: 'Dinner travels {metres} from the stove to the table',
  kitchenFarFromTableSay: 'Dinner will be cold by the time it gets to the table.',
  kitchenNearTable: 'The table is right by the kitchen',
  kitchenNearTableSay: 'Love having the table right by the kitchen.',
  seatFacesTv: 'A comfy seat faces the TV',
  seatFacesTvSay: 'Perfect spot for watching TV.',
  tvNoSeat: 'Nowhere to sit facing the TV',
  tvNoSeatSay: 'Where am I meant to sit to watch this?',
  worktopShort: 'Only {metres} of worktop in the kitchen',
  worktopShortSay: 'This kitchen’s tiny!',
  worktopGenerous: '{metres} of worktop to cook on',
  worktopGenerousSay: 'So much room to cook!',
  darkRoom: (p: MessageParams) => `No window in the ${room(p)}`,
  darkRoomSay: 'It’s so dark in here.',
  brightRoom: (p: MessageParams) => `Lovely daylight in the ${room(p)}`,
  brightRoomSay: 'Lovely light in here.',
  bedroomOffLiving: (p: MessageParams) => `A bedroom opens straight onto the ${room(p)}`,
  bedroomOffLivingSay: 'Everyone can see right into the bedroom.',
  privateBedrooms: 'Every bedroom has its privacy',
  privateBedroomsSay: 'Nice and private in here.',
  bathroomOffLiving: (p: MessageParams) => `The bathroom opens onto the ${room(p)}`,
  bathroomOffLivingSay: 'The bathroom door opens right onto everyone!',
  doorsClash: 'Two doors swing into each other',
  doorsClashSay: 'These doors keep banging into each other.',
  doorBlocked: 'Furniture stands in a door’s swing',
  doorBlockedSay: 'This door won’t open properly.',
  deadEndCorridor: 'A {metres} corridor leads nowhere',
  deadEndCorridorSay: 'What is this corridor even for?',
  crampedRoom: (p: MessageParams) => `The ${room(p)} is crammed with furniture`,
  crampedRoomSay: 'I can barely move in here.',
  unreachableSpot: 'Out of everyone’s reach: {item}',
  unreachableSpotSay: 'How do I even get over there?',
  storeyCutOff: 'No stairs lead to one of the storeys',
  storeyCutOffSay: 'How do we get upstairs?',
  noToiletOnFloor: 'No toilet on a storey with bedrooms',
  noToiletOnFloorSay: 'No toilet up here?',
  noTable: 'There is no table to eat at',
  noTableSay: 'Where do we eat?',
  tableTooSmall: (p: MessageParams) =>
    fill(plural(Number(p.people), { one: 'The table seats {seats} for {people} person', other: 'The table seats {seats} for {people} people' }, 'en'), p),
  tableTooSmallSay: 'We don’t all fit at the table.',
  tableSeatsEveryone: 'The table seats everyone',
  tableSeatsEveryoneSay: 'Room at the table for all of us.',

  noToilet: 'There is no toilet anywhere in the house',
  noToiletSay: 'Wait, where’s the toilet?',
  openToilet: 'The toilet has no room of its own',
  openToiletSay: 'A toilet out in the open? Really?',
  noFrontDoor: 'There is no door in from outside',
  noFrontDoorSay: 'How do we even get in?',
  bedInOpenSpace: 'A bed stands in the kitchen space',
  bedInOpenSpaceSay: 'Sleeping next to the fridge…',

  // What the day found.
  ateAtTable: 'Everyone ate at the table',
  ateStanding: (p: MessageParams) => fill(plural(Number(p.count), { one: '{count} meal eaten standing up', other: '{count} meals eaten standing up' }, 'en'), p),
  ateStandingSay: 'Eating standing up again…',
  queuedBathroom: '{resident} queued {minutes} min for the bathroom',
  queuedBathroomSay: 'Is anyone ever coming out of that bathroom?',
  noBathroomQueue: 'Nobody had to queue for the bathroom',
  longTrip: '{resident} walked {metres} to one thing: {item}',
  everyoneHasBed: 'Everyone had a bed',
  sleptOnSofa: '{resident} slept on the sofa',
  sleptOnFloor: '{resident} slept on the floor',
  couldNotEat: 'Nothing to cook or eat with',
  couldNotWash: 'Nowhere to wash',
  nothingToDo: 'Nothing to do all day',
  stairsForAvoider: (p: MessageParams) =>
    fill(plural(Number(p.count), { one: '{resident} had to take the stairs, which they avoid', other: '{resident} had to take the stairs {count} times, which they avoid' }, 'en'), p),
  enjoyedGarden: '{resident} loved the garden',
  noGarden: '{resident} missed having a garden',
  workedAtDesk: '{resident} worked at a proper desk',
  noDesk: '{resident} had no desk to work at',
  kidsPlayed: 'The children found plenty to play with',

  // The rating card.
  title: 'Move-in day',
  starsLabel: (p: MessageParams) => fill(plural(Number(p.stars), { one: 'Rated {stars} star out of 3', other: 'Rated {stars} stars out of 3' }, 'en'), p),
  score: 'Score {score} of 100',
  feedback: 'Client feedback',
  loved: 'What they loved',
  bothered: 'What bothered them',
  wishes: 'Wishes',
  wishMet: 'Met',
  wishMissed: 'Not met',
  fee: 'Fee ({stars} of 3 stars)',
  bonus: 'Bonus for money left over',
  paid: 'Paid',
  refused: 'The clients refused the house: it can’t be lived in, so nothing is paid.',
  continue: 'Continue',
  residentFallback: 'Resident {n}',
  /** A reason with no name of its own, said by a resident: "Ana: …". */
  saidBy: '{resident}: “{line}”',

  // The wishes' names (WishId).
  wishKitchenWithWorktop: 'A kitchen with a proper worktop',
  wishHomeOffice: 'A home office',
  wishNoStairsNeeded: 'Everything without climbing stairs',
  wishKidsShareBedroom: 'The children share a bedroom',
  wishTableSeatsEveryone: 'A table that seats everyone',
  wishGardenSeat: 'Somewhere to sit in the garden',
  wishBathroomEveryFloor: 'A bathroom on every storey',
  wishBedroomAwayFromLiving: 'Bedrooms away from the living room',
  wishReadingCorner: 'A reading corner',
  wishMusicCorner: 'A corner for music',
  wishBrightRooms: 'Bright rooms',
  wishUnderBudget: 'Stay under budget',
};
