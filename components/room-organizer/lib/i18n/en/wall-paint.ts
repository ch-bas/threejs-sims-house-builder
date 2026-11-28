/** The wall paint panel (#1039): surfaces, finishes, palettes, the faces and sides it paints, wall visibility. */
export const wallPaint = {
  title: 'Paint',
  surfaceAria: 'Paint surface',
  surfaceWalls: 'Walls',
  surfaceFloor: 'Floor',

  // Section headings
  wallPattern: 'Wall Pattern',
  floorPattern: 'Floor Pattern',
  applyTo: 'Apply To',
  interiorWallSelected: '· Interior wall selected',
  wallSelected: '· Wall selected',
  wallVisibility: 'Wall Visibility',
  wallColour: 'Wall Colour · {palette}',
  floorColour: 'Floor Colour · {palette}',
  demolishWall: 'Demolish wall',

  // Wall finishes
  wallSolid: 'Solid',
  wallSiding: 'Siding',
  wallBrick: 'Brick',
  wallPanel: 'Panel',
  wallPaper: 'Paper',
  wallPlaster: 'Plaster',
  wallTile: 'Tile',

  // Floor finishes
  floorWood: 'Wood',
  floorTile: 'Tile',
  floorCarpet: 'Carpet',
  floorConcrete: 'Concrete',
  floorSolid: 'Solid',

  // Palettes
  wallPaletteAria: 'Wall colour palette',
  floorPaletteAria: 'Floor colour palette',
  palettePastel: 'Pastels',
  paletteWarm: 'Warm',
  paletteCool: 'Cool',
  paletteNeutral: 'Neutral',
  paletteWood: 'Wood',
  paletteStone: 'Stone',
  paletteBold: 'Bold',

  // Apply to
  applyAria: 'Apply paint to',
  applyAll: 'All',
  applyAllTitle: 'Apply to every exterior wall',
  applyNorthTitle: 'Apply to north wall only',
  applyEastTitle: 'Apply to east wall only',
  applySouthTitle: 'Apply to south wall only',
  applyWestTitle: 'Apply to west wall only',
  compassN: 'N',
  compassE: 'E',
  compassS: 'S',
  compassW: 'W',

  // Inside or outside of the outer walls
  faceAria: 'Paint which face of the outer walls',
  faceInside: 'Inside',
  faceInsideShort: 'In',
  faceInsideTitle: 'Paint the rooms’ side of the outer walls',
  faceOutside: 'Outside',
  faceOutsideShort: 'Out',
  faceOutsideTitle: 'Paint the facade',
  matchInside: 'Match inside',
  matchInsideTitle: 'Match inside: give the facade the inside finish again',

  // Partition sides
  sideAria: 'Paint which side',
  sideA: 'Side A',
  sideB: 'Side B',
  sideBoth: 'Both',
  sideATitle: 'Paint side A only',
  sideBTitle: 'Paint side B only',
  sideBothTitle: 'Paint both sides',

  // Wall visibility
  visibilityAria: 'Wall visibility',
  restoreNorth: 'Restore north wall',
  restoreEast: 'Restore east wall',
  restoreSouth: 'Restore south wall',
  restoreWest: 'Restore west wall',
  removeNorth: 'Remove north wall (open side)',
  removeEast: 'Remove east wall (open side)',
  removeSouth: 'Remove south wall (open side)',
  removeWest: 'Remove west wall (open side)',

  // Swatches
  useColour: 'Use colour {colour}',
  customColourTitle: 'Pick a custom colour',
  customColour: 'Custom colour',
} as const;
