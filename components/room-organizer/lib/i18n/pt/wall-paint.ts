import type { Translation } from '../core';
import type { wallPaint as en } from '../en/wall-paint';

export const wallPaint: Translation<typeof en> = {
  title: 'Pintura',
  surfaceAria: 'Superfície a pintar',
  surfaceWalls: 'Paredes',
  surfaceFloor: 'Piso',

  // Section headings
  wallPattern: 'Padrão da parede',
  floorPattern: 'Padrão do piso',
  applyTo: 'Aplicar em',
  interiorWallSelected: '· Parede interna selecionada',
  wallSelected: '· Parede selecionada',
  wallVisibility: 'Visibilidade das paredes',
  wallColour: 'Cor da parede · {palette}',
  floorColour: 'Cor do piso · {palette}',
  demolishWall: 'Demolir parede',

  // Wall finishes
  wallSolid: 'Lisa',
  wallSiding: 'Revestimento',
  wallBrick: 'Tijolo',
  wallPanel: 'Painel',
  wallPaper: 'Papel',
  wallPlaster: 'Reboco',
  wallTile: 'Azulejo',

  // Floor finishes
  floorWood: 'Madeira',
  floorTile: 'Cerâmica',
  floorCarpet: 'Carpete',
  floorConcrete: 'Concreto',
  floorSolid: 'Liso',

  // Palettes
  wallPaletteAria: 'Paleta de cores da parede',
  floorPaletteAria: 'Paleta de cores do piso',
  palettePastel: 'Pastéis',
  paletteWarm: 'Quentes',
  paletteCool: 'Frias',
  paletteNeutral: 'Neutras',
  paletteWood: 'Madeira',
  paletteStone: 'Pedra',
  paletteBold: 'Vivas',

  // Apply to
  applyAria: 'Aplicar a pintura em',
  applyAll: 'Todas',
  applyAllTitle: 'Aplicar em todas as paredes externas',
  applyNorthTitle: 'Aplicar só na parede norte',
  applyEastTitle: 'Aplicar só na parede leste',
  applySouthTitle: 'Aplicar só na parede sul',
  applyWestTitle: 'Aplicar só na parede oeste',
  compassN: 'N',
  compassE: 'L',
  compassS: 'S',
  compassW: 'O',

  // Inside or outside of the outer walls
  faceAria: 'Qual face das paredes externas pintar',
  faceInside: 'Interna',
  faceInsideShort: 'Int.',
  faceInsideTitle: 'Pintar o lado dos cômodos das paredes externas',
  faceOutside: 'Externa',
  faceOutsideShort: 'Ext.',
  faceOutsideTitle: 'Pintar a fachada',
  matchInside: 'Igualar à interna',
  matchInsideTitle: 'Igualar à interna: dar de novo à fachada o acabamento interno',

  // Partition sides
  sideAria: 'Qual lado pintar',
  sideA: 'Lado A',
  sideB: 'Lado B',
  sideBoth: 'Ambos',
  sideATitle: 'Pintar só o lado A',
  sideBTitle: 'Pintar só o lado B',
  sideBothTitle: 'Pintar os dois lados',

  // Wall visibility
  visibilityAria: 'Visibilidade das paredes',
  restoreNorth: 'Restaurar a parede norte',
  restoreEast: 'Restaurar a parede leste',
  restoreSouth: 'Restaurar a parede sul',
  restoreWest: 'Restaurar a parede oeste',
  removeNorth: 'Remover a parede norte (lado aberto)',
  removeEast: 'Remover a parede leste (lado aberto)',
  removeSouth: 'Remover a parede sul (lado aberto)',
  removeWest: 'Remover a parede oeste (lado aberto)',

  // Swatches
  useColour: 'Usar a cor {colour}',
  customColourTitle: 'Escolher uma cor personalizada',
  customColour: 'Cor personalizada',
};
