/** Undo and redo labels, removal and lock notices, screen-reader lines (#1040). */
import type { MessageParams } from '../core';

/** An item's name, or how many: the target of an undo label. */
const what = (p: MessageParams): string => (p.item !== undefined ? String(p.item) : `${p.count} items`);
/** The storey, when the house has several. */
const on = (p: MessageParams): string => (p.floor !== undefined ? ` on ${p.floor}` : '');
/** "the east wall", "the inner east wall" (a wall of the cut corner). */
const wall = (p: MessageParams): string => `the ${p.inner ? 'inner ' : ''}${p.side} wall`;

export const editor = {
  // lib/editor-notices.ts
  lockedNoteTouch: 'Locked in place. Tap Unlock to move or turn it.',
  lockedNotePointer: 'Locked in place. Press U or Unlock to move or turn it.',
  lockedOneTouch: '{item} is locked. Tap Unlock to move or turn it.',
  lockedOnePointer: '{item} is locked. Press U or Unlock to move or turn it.',
  lockedManyTouch: 'These {count} items are locked. Tap Unlock to move or turn them.',
  lockedManyPointer: 'These {count} items are locked. Press U or Unlock to move or turn them.',
  removedOne: 'Removed {item}',
  removedMany: 'Removed {count} items',
  removedOneFrom: 'Removed {item} from {floor}',
  removedManyFrom: 'Removed {count} items from {floor}',
  removedUnnamed: 'item',
  wallGoneWithOne: 'Removed the wall and its {item}',
  wallGoneWithMany: 'Removed the wall and the {count} items on it',
  wallsGoneWithOne: 'Removed the walls and the {item} on them',
  wallsGoneWithMany: 'Removed the walls and the {count} items on them',
  undoStale: 'The house has changed since. Use Undo in the toolbar (Ctrl+Z) to step back.',
  undoButton: 'Undo',

  // lib/history-label.ts: the phrase after "Undo: " (item: a name, or count: how many; floor: the storey)
  stepMove: (p: MessageParams) => `move ${what(p)}${on(p)}`,
  stepTurn: (p: MessageParams) => `turn ${what(p)}${on(p)}`,
  stepResize: (p: MessageParams) => `resize ${what(p)}${on(p)}`,
  stepRecolour: (p: MessageParams) => `recolour ${what(p)}${on(p)}`,
  stepLock: (p: MessageParams) => `lock ${what(p)}${on(p)}`,
  stepUnlock: (p: MessageParams) => `unlock ${what(p)}${on(p)}`,
  stepGroup: (p: MessageParams) => `group ${what(p)}${on(p)}`,
  stepUngroup: (p: MessageParams) => `ungroup ${what(p)}${on(p)}`,
  stepEdit: (p: MessageParams) => `edit ${what(p)}${on(p)}`,
  stepAdd: (p: MessageParams) => `add ${what(p)}${on(p)}`,
  stepRemove: (p: MessageParams) => `remove ${what(p)}${on(p)}`,
  stepWalls: (p: MessageParams) => `change the walls${on(p)}`,
  stepWallShown: (p: MessageParams) => `show or hide a wall${on(p)}`,
  stepZones: (p: MessageParams) => `change the zones${on(p)}`,
  stepDimension: (p: MessageParams) => `pin or unpin a dimension${on(p)}`,
  stepStoreyHeight: (p: MessageParams) => `change the storey height${on(p)}`,
  stepFinish: (p: MessageParams) => `change the finish${on(p)}`,
  stepFloorEdit: (p: MessageParams) => `edit the floor${on(p)}`,
  stepReorderFloors: 'reorder the floors',
  stepAddFloor: 'add floor “{name}”',
  stepRemoveFloor: 'remove floor “{name}”',
  stepChangeFloors: 'change the floors',
  stepRenameFloor: 'rename floor “{name}”',
  stepLoad: 'load “{name}”',
  stepHouseShape: 'change the house shape',
  stepSeveralFloors: 'change several floors',
  stepRenameHouse: 'rename the house',
  stepResizeHouse: 'resize the house',
  stepRoof: 'change the roof',
  stepGrounds: 'change the garden surfaces',
  stepHouse: 'change the house',

  // lib/announce.ts: the status line (side: north/east/south/west; inner: 1 for a wall of the cut corner)
  placeInPorch: 'in the porch',
  placeInWall: (p: MessageParams) => `in ${wall(p)}`,
  placeThroughWall: (p: MessageParams) => `through ${wall(p)}`,
  placeFromWall: (p: MessageParams) => `${p.distance} from ${wall(p)}`,
  placeGarden: 'in the garden',
  placeOutside: 'outside',
  placeGardenFromWall: (p: MessageParams) => `in the garden, ${p.distance} from ${wall(p)}`,
  placeOutsideFromWall: (p: MessageParams) => `outside, ${p.distance} from ${wall(p)}`,
  placeTurned: 'turned {degrees}°',
  groupTurned: (p: MessageParams) =>
    `${p.count === 1 ? '1 item' : `${p.count} items`} turned ${p.degrees}°${Number(p.locked) > 0 ? `; ${p.locked} locked stayed` : ''}.`,
  lockedOne: '{item} locked.',
  unlockedOne: '{item} unlocked.',
  lockedMany: '{count} items locked.',
  unlockedMany: '{count} items unlocked.',
  undone: 'Undone.',
  redone: 'Redone.',
  undoneStep: 'Undone: {label}.',
  redoneStep: 'Redone: {label}.',
  // lib/item-cycle.ts: Tab selects an item
  selectedOf: '{item} selected, {index} of {count}.',
  selectedOfLocked: '{item} selected, {index} of {count}. Locked.',

  // three/roof.ts and lib/dormers.ts: roof styles and dormer fronts
  roofNone: 'No roof',
  roofFlat: 'Flat',
  roofGable: 'Gable',
  roofHipped: 'Hipped',
  dormerRibbon: 'Ribbon window',
  dormerCasements: 'Casement pair',
  dormerFrench: 'French doors + side lights',
  dormerJuliet: 'French doors + Juliet balcony',
  // lib/modes.ts: Build Tools tiles and the strip's title
  toolStructure: 'Openings',
  toolWalls: 'Walls',
  toolSeating: 'Seating',
  toolTables: 'Tables',
  toolBedroom: 'Bedroom',
  toolStorage: 'Storage',
  toolKitchen: 'Kitchen',
  toolBathroom: 'Bathroom',
  toolDecor: 'Decor',
  toolElectronics: 'Tech',
  toolSecurity: 'Security',
  toolOutdoor: 'Outdoor',
  toolPeople: 'People',
  toolsFurniture: 'Furniture',
  toolsBuild: 'Build Tools',

  // lib/cctv-models.ts: the camera menu
  cctvDome: 'Wide-angle dome',
  cctvBullet: 'Long-range barrel',
  cctvPtz: 'Pan-tilt-zoom dome',
  cctvIndoor: 'Compact indoor pod',
  cctvBattery: 'Wireless spotlight cam',
  cctvExample: 'e.g. {brand} {model}',

  // lib/message-lists.ts and lib/announce.ts: joints and ends (zh/ja: 、 ， 。 with no spaces)
  listSeparator: ', ',
  listSemicolon: '; ',
  clauseSeparator: ', ',
  sentenceSeparator: ' ',
  sentenceEnd: '{text}.',
  placeWithCollision: '{where} {collision}',
} as const;
