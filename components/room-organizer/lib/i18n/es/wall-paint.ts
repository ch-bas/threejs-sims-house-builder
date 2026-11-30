import type { Translation } from '../core';
import type { wallPaint as en } from '../en/wall-paint';

export const wallPaint: Translation<typeof en> = {
  title: 'Pintura',
  surfaceAria: 'Superficie que pintar',
  surfaceWalls: 'Paredes',
  surfaceFloor: 'Suelo',

  // Section headings
  wallPattern: 'Acabado de pared',
  floorPattern: 'Acabado de suelo',
  applyTo: 'Aplicar a',
  interiorWallSelected: '· Tabique seleccionado',
  wallSelected: '· Pared seleccionada',
  wallVisibility: 'Visibilidad de las paredes',
  wallColour: 'Color de pared · {palette}',
  floorColour: 'Color de suelo · {palette}',
  demolishWall: 'Demoler pared',

  // Wall finishes
  wallSolid: 'Liso',
  wallSiding: 'Revestimiento',
  wallBrick: 'Ladrillo',
  wallPanel: 'Paneles',
  wallPaper: 'Papel',
  wallPlaster: 'Yeso',
  wallTile: 'Azulejo',

  // Floor finishes
  floorWood: 'Madera',
  floorTile: 'Baldosa',
  floorCarpet: 'Alfombra',
  floorConcrete: 'Hormigón',
  floorSolid: 'Liso',

  // Palettes
  wallPaletteAria: 'Paleta de colores de pared',
  floorPaletteAria: 'Paleta de colores de suelo',
  palettePastel: 'Pasteles',
  paletteWarm: 'Cálidos',
  paletteCool: 'Fríos',
  paletteNeutral: 'Neutros',
  paletteWood: 'Madera',
  paletteStone: 'Piedra',
  paletteBold: 'Intensos',

  // Apply to
  applyAria: 'Aplicar la pintura a',
  applyAll: 'Todas',
  applyAllTitle: 'Aplicar a todas las paredes exteriores',
  applyNorthTitle: 'Aplicar solo a la pared norte',
  applyEastTitle: 'Aplicar solo a la pared este',
  applySouthTitle: 'Aplicar solo a la pared sur',
  applyWestTitle: 'Aplicar solo a la pared oeste',
  compassN: 'N',
  compassE: 'E',
  compassS: 'S',
  compassW: 'O',

  // Inside or outside of the outer walls
  faceAria: 'Qué cara de las paredes exteriores pintar',
  faceInside: 'Interior',
  faceInsideShort: 'Int.',
  faceInsideTitle: 'Pintar el lado de las habitaciones de las paredes exteriores',
  faceOutside: 'Exterior',
  faceOutsideShort: 'Ext.',
  faceOutsideTitle: 'Pintar la fachada',
  matchInside: 'Igual que el interior',
  matchInsideTitle: 'Igual que el interior: volver a dar a la fachada el acabado interior',

  // Partition sides
  sideAria: 'Qué lado pintar',
  sideA: 'Lado A',
  sideB: 'Lado B',
  sideBoth: 'Ambos',
  sideATitle: 'Pintar solo el lado A',
  sideBTitle: 'Pintar solo el lado B',
  sideBothTitle: 'Pintar ambos lados',

  // Wall visibility
  visibilityAria: 'Visibilidad de las paredes',
  restoreNorth: 'Restaurar la pared norte',
  restoreEast: 'Restaurar la pared este',
  restoreSouth: 'Restaurar la pared sur',
  restoreWest: 'Restaurar la pared oeste',
  removeNorth: 'Quitar la pared norte (lado abierto)',
  removeEast: 'Quitar la pared este (lado abierto)',
  removeSouth: 'Quitar la pared sur (lado abierto)',
  removeWest: 'Quitar la pared oeste (lado abierto)',

  // Swatches
  useColour: 'Usar el color {colour}',
  customColourTitle: 'Elegir un color personalizado',
  customColour: 'Color personalizado',
};
