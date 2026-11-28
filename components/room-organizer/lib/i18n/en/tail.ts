import { type MessageParams, fill, plural } from '../core';

/** `{count}` picks the form; the other slots fill after. */
const counted = (p: MessageParams, one: string, other: string): string => fill(plural(Number(p.count), { one, other }, 'en'), p);

/** The panels the first passes missed (#1039): walls and floor, the start chooser, zones and the zone chip. */
export const tail = {
  // Walls & floor
  wallsTitle: '🎨 Walls & Floor',
  floorPatternLabel: 'Floor Pattern',
  floorPatternAria: 'Floor pattern',
  wallPatternLabel: 'Wall Pattern',
  wallPatternAria: 'Wall pattern',
  wallNorth: 'North wall',
  wallSouth: 'South wall',
  wallEast: 'East wall',
  wallWest: 'West wall',
  floorSolid: 'Solid',
  floorWood: 'Wood Planks',
  floorTile: 'Tile',
  floorCarpet: 'Carpet',
  floorConcrete: 'Concrete',
  wallSolid: 'Solid',
  wallBrick: 'Brick',
  wallWallpaper: 'Wallpaper',
  wallPanel: 'Wood Panel',
  wallPlaster: 'Plaster',
  wallSiding: 'Siding',
  wallTile: 'Tile',

  // Start chooser
  welcomeTitle: 'Welcome to the game',
  welcomeTagline: 'A 3D home builder for the modern web',
  welcomeIntro: 'Build walls and doors in DESIGN, fill the rooms in FURNISH, then look around in EXPLORE. How would you like to start?',
  startEmpty: 'Start empty',
  surpriseTemplate: 'Surprise me with a template',
  pickTemplate: 'Or pick a template',

  // Zone chip
  zoneDrawTouch: 'Drag to add, tap to adjust',
  zoneDrawHint: 'Drag to add a zone · click one to adjust · Esc to stop',
  stopDrawingZones: 'Stop drawing zones',
  done: 'Done',
  nameThisZone: 'Name this zone',
  zoneName: 'Zone name',
  save: 'Save',

  // Zones panel
  zonesTitle: '🏷️ Zones',
  drawingZones: '✏️ Drawing zones — click to stop',
  drawZone: '✏️ Draw zone',
  drawingHint: 'Drag a rectangle on the 2D plan, then name it.',
  nameRoomsHint: 'Name the rooms of this floor to see what each one costs and measures.',
  tooManyWalls: 'Rooms aren’t found on a floor with over {count} walls.',
  roomsWithoutName: 'Rooms without a name',
  closedRoom: 'Closed room · {area}',
  nameThisRoom: 'Name this room',
  zonesOnFloor: 'Zones on this floor',
  zoneColour: '{zone} colour',
  renameZone: 'Rename {zone}',
  rename: 'Rename',
  deleteZone: 'Delete {zone}',
  zoneStats: (p: MessageParams) => counted(p, '{count} item · {cost} · {area}', '{count} items · {cost} · {area}'),
  zoneStatsFollows: (p: MessageParams) =>
    counted(p, '{count} item · {cost} · {area} · follows its walls', '{count} items · {cost} · {area} · follows its walls'),
  zoneFloorPattern: '{zone} floor pattern',
  zoneFloorColour: '{zone} floor colour',
  storeyFloor: 'Storey floor',
  reset: 'Reset',
  /** A new zone's name until it is renamed, saved as shown (lib/zones defaultZoneName). */
  zoneDefaultName: 'Zone {number}',
} as const;
