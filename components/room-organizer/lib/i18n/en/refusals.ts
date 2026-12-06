/** Refusal reasons: why an edit, placement or tool use is refused (#1040). */
import type { MessageParams } from '../core';

/** How the doors in a clearance note open: one verb, or `mixed` for doors that open in different ways. */
const OPENS: Readonly<Record<string, readonly [string, string]>> = {
  swing: ['swings open', 'swing open'],
  slide: ['slides open', 'slide open'],
  fold: ['folds open', 'fold open'],
  lift: ['lifts open', 'lift open'],
  mixed: ['opens', 'open'],
};

function opens(how: MessageParams[string] | undefined, many: boolean): string {
  const forms = OPENS[String(how)] ?? OPENS.mixed!;
  return forms[many ? 1 : 0];
}

export const refusals = {
  // Why an item shows red (lib/collision-reason)
  collisionBounds: 'Part of it is outside the room.',
  collisionBuilding: 'Outdoor items go outside the house.',
  collisionPorch: 'It stands in the porch, which is outside the house.',
  collisionStairwell: 'It stands over the stairwell hole.',
  collisionPartition: 'It stands inside an interior wall.',
  collisionItem: 'It overlaps the {item}.',
  collisionAnotherItem: 'It overlaps another item.',

  // Barn and pocket door tracks (lib/opening-walls)
  pocketInOuterWall: 'A pocket door slides into a partition: put it in an inside wall.',
  railPastEnd: 'The barn door’s rail would run past the end of the wall.',
  pocketPastEnd: 'The pocket door’s pocket would run past the end of the wall.',
  railAcrossPorch: 'The barn door’s rail would run across the porch.',
  pocketAcrossPorch: 'The pocket door’s pocket would run across the porch.',
  railAcrossItem: 'The barn door’s rail would run across the {item}.',
  pocketAcrossItem: 'The pocket door’s pocket would run across the {item}.',
  railIntoWall: 'The barn door’s rail would run into a wall.',
  pocketIntoWall: 'The pocket door’s pocket would run into a wall.',
  itemInRail: 'The {item} would stand in the barn door’s rail.',
  itemInPocket: 'The {item} would stand in the pocket door’s pocket.',

  // Funds and the hard budget (lib/budget)
  fundsPlainAmount: 'Funds take a plain amount, like {amount}',
  fundsUpTo: 'Funds go up to {amount}',
  fundsStartAt: 'Funds start at {amount}',
  floorCloneOverBudget: 'Cloning {floor} buys {amount} of furniture. {reason}',
  templateOverBudget: 'Over budget: the {template} costs {price}, and {left} is left once this house sells back',
  overBudget: 'Over budget: {left} left',

  // Door swings (lib/door-clearance). `names` is the joined list, `count` how many, `how` swing/slide/fold/lift/mixed.
  doorSwingBlocked: (p: MessageParams) =>
    `The ${String(p.names)} ${Number(p.count) === 1 ? 'stands' : 'stand'} where it ${opens(p.how, false)}.`,
  itemInDoorSwing: (p: MessageParams) =>
    `It ${p.hung ? 'hangs' : 'stands'} where the ${String(p.names)} ${opens(p.how, Number(p.count) > 1)}.`,

  // The corner cut-out (lib/cutout)
  dormersOnL: 'Dormers stand only on a rectangular house’s roof. Remove the dormers before cutting the corner.',
  dormersNeedRectangle: 'Dormers stand only on a rectangular house’s roof: fill in the corner cut-out to add one.',
  cutoutThroughEntrance: 'That corner would cut through the recessed entrance. Move the entrance first.',
  stairsInCorner: 'The {item} stands in that corner. Move it first.',
  noClearSpot: 'There is no clear spot left for the {item}. Make room or remove it first.',
  wouldLandOn: 'The {item} would land on the {other}. Move one of them first.',
  lockedWouldMove: 'The {item} is locked and would have to move. Unlock it first.',
  cutoutWings: 'A cut-out has to leave {length} of house on each wing.',
  resizeWings: 'The house has to keep {length} on each wing beside its cut corner.',

  // Garden surfaces (lib/grounds): why one isn't shown, and why one isn't laid
  groundNoteTooSmall: 'too little of it is left clear',
  groundNoteOnHouse: 'the house covers it',
  groundNoteOnSteps: 'the porch steps cover it',
  groundNoteByNeighbour: 'the house next door stands there',
  groundNoteOffLot: 'it reaches past the lot, {margin} m round the house',
  groundNoteOnPavement: 'it lies on the pavement',
  groundNoteOnSurface: 'another garden surface lies there',
  groundTooSmall: 'Too small for a garden surface: drag out at least 30 cm each way.',
  groundOnHouse: 'Garden surfaces go on the lot around the house, not on it.',
  groundOnSteps: 'That’s the porch steps: lay the surface beside them.',
  groundByNeighbour: 'The house next door stands there.',
  groundOffLot: 'Garden surfaces stay on the lot, within {margin} m of the house.',
  groundOnPavement: 'The pavement runs up to the front wall: there is no front garden to lay it on.',
  groundOnSurface: 'That overlaps another garden surface.',
  groundTooMany: 'A lot holds at most {max} garden surfaces: remove one first.',

  // Room stamps (lib/room-stamp)
  stampWallsThere: 'Those walls are already there.',
  stampAcrossPorch: "A room can't cross the porch: it's outside the house.",
  stampAcrossCorner: "A room can't cross the corner: it's outside the house.",
  floorWallsFull: 'This floor has as many walls as it can hold.',

  // Moving, copying and mirroring a room (lib/room-transfer)
  noRoomHere: 'There is no closed room there.',
  roomWithHoles: "A room with a stairwell or another room inside it can't move yet.",
  roomAgainstPorch: 'A room against the porch or a stairwell stays where it is.',
  stairsStayWithRoom: "{item} can't move with a room: move the stairs on their own.",
  lockedInRoom: '{item} is locked: unlock it to move the room.',
  roomWontFit: "The room wouldn't fit inside the house there.",
  roomOnPorch: "A room can't stand on the porch or over a stairwell.",
  roomOnZone: 'The room would land on {zone}.',
  copyOnItself: 'The copy would land on the room itself.',
  wallThroughRoom: 'Another wall would run through the room there.',
  storeyWallsFull: 'This storey has as many walls as it can hold.',
  storeyItemsFull: 'This storey has as many items as it can hold.',
  storeyZonesFull: 'This storey has as many zones as it can hold.',
  itemLeavesWall: '{item} would leave its wall there.',
  itemInOuterWall: '{item} would end up in an outer wall there.',
  itemOutsideHouse: '{item} would end up outside the house there.',
  zoneWontFit: "{zone} wouldn't fit there as a zone.",
  itemWouldOverlap: '{item} would overlap something there.',
  decorOverOpening: '{decor} would end up over {opening}.',
  noFreeSpot: "There's no free spot for the copy here or beside it.",
  noFreeSpotBecause: "There's no free spot for the copy here or beside it. {reason}",

  // Moving walls (lib/wall-edit, hooks/use-wall-edit, hooks/use-wall-draft)
  openingOnWallAxis: '{item} stays lined up with its wall: it can only be turned round.',
  wallItemWontFit: "{item} wouldn't fit on that wall any more: move it first.",
  wallBothWontFit: "{first} and {second} wouldn't both fit on that wall any more: move one first.",
  wallDecorOverOpening: '{decor} would end up over {opening}: move one first.',
  porchWallMoves: "The porch's back wall moves with the entrance.",
  wallTooShort: 'That would leave a wall too short to stand.',
  wallThroughPorch: "A wall can't run through the porch: it's outside the house.",
  wallThroughCorner: "A wall can't run through the corner: it's outside the house.",
  wallOnWall: 'That would put one wall on top of another.',
  wallPastOutside: 'A {length} wall from here runs past the outside wall.',
  porchWallGoes: "The porch's back wall goes with the entrance: remove the entrance instead.",

  // The recessed entrance (lib/street)
  entranceTooNarrow: "The recess doesn't fit on this front wall — widen the house.",
  entranceTooShallow: "The recess doesn't fit in this house — deepen the house.",
  entranceNoStreetStorey: 'No storey at street level — lower the street or add a floor above it.',
  entranceTooLow: 'The storey at street level is too low for a porch.',
  entranceCutoutClash: 'The recess runs into the corner cut out of the house — move it along the wall.',

  // The catalogue, files and EXPLORE
  gardenOnGround: 'Garden items go on the ground floor',
  closeDialogFirst: 'Close the open dialog first, then try the file again.',
  backupTooLarge: 'This backup is too large to open here ({size} MB; backups open up to {limit} MB).',
  dropOneFile: 'Drop one file at a time.',
  openOneFile: 'Open one file at a time.',
  dropNotHouseFile: '“{file}” isn’t a house file. Drop a .json house or backup.',
  openNotHouseFile: '“{file}” isn’t a house file. Open a .json house or backup.',
  notWhileExploring: 'Not while exploring — switch to DESIGN or FURNISH to change the house',
  notWhileTouring: 'A shared house — Keep a copy to edit it',

  // Zones drawn on the plan (hooks/use-canvas-2d-interaction)
  zoneOnPorch: 'The porch is outside the house, so it can’t be a zone.',
  zoneInCorner: 'That corner is outside the house, so it can’t be a zone.',

  // Pinned dimensions (hooks/use-measure-tool)
  dimensionsFull: 'A floor keeps at most {max} pinned dimensions: unpin one first.',
  dimensionCantPin: 'That measurement can’t be pinned.',
  dimensionPinned: 'Pinned {length} on the plan',
  dimensionUnpinned: 'Dimension unpinned.',

  // A run of items in the placement ghost (hooks/use-placement-ghost)
  runLabel: '{length} · {count} × {item}',
  runBlocked: '{item} in the way',
} as const;
