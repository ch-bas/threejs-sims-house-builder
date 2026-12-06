import { fill, plural, type MessageParams } from '../core';

/** The materials estimate (#1105), the shopping list (#1127) and the furniture cut-outs (#1126). */
export const takeoff = {
  // panels/takeoff-panel.tsx, lib/takeoff-sheet.ts
  title: 'Materials estimate',
  estimateNote: 'An estimate from the plan, not a quote. Walls are measured at the full storey height. Check sizes and prices before you buy.',
  wholeFloor: 'Whole floor',
  roomNumber: 'Room {number}',
  outsideWalls: 'Outside walls',
  /** Partitions that bound no room: stubs, free-standing dividers. */
  otherWalls: 'Other walls',
  surfaceFloor: 'Floor',
  surfaceWalls: 'Walls',
  surfaceSkirting: 'Skirting',
  materialPaint: 'Paint',
  materialWallTiles: 'Wall tiles',
  materialWallpaper: 'Wallpaper',
  materialFloorTiles: 'Floor tiles',
  materialWoodFloor: 'Wood flooring',
  materialCarpet: 'Carpet',
  materialConcrete: 'Concrete',
  materialPlainFloor: 'Plain flooring',
  materialSkirting: 'Skirting board',
  /** amount: a decimal number of litres. */
  litres: '{amount} L',
  rates: 'Rates',
  /** unit: the area unit, "m²" or "sq ft". */
  coverage: 'One litre of paint covers ({unit})',
  coats: 'Coats of paint',
  waste: 'Cutting allowance on tiles and coverings (%)',
  /** material: a material name; unit: "L", "m²", "sq ft", "m" or "ft". */
  priceLabel: '{material}: price per {unit}',
  resetRates: 'Back to the default rates',
  total: 'Total (estimate)',
  /** Said when a rate changes. amount: an amount of money. */
  totalSaid: 'Estimate total {amount}.',
  csvHint: 'Download the estimate as a spreadsheet, in metres.',
  print: 'Print',
  printEstimateHint: 'Print the estimate as a sheet to take to the shop.',
  nothingToMeasure: 'Nothing to measure yet.',
  colFloor: 'Floor',
  colRoom: 'Room',
  colMaterial: 'Material',
  colMeasured: 'Measured',
  colToBuy: 'To buy',
  colUnitPrice: 'Unit price',
  colCost: 'Cost',
  sheetTitle: 'Materials estimate: {house}',
  /** coverage: an area such as "10 m²"; coats: a whole number; waste: a percentage number. */
  ratesSummary: (p: MessageParams) => fill(plural(Number(p.coats), { one: 'One litre of paint covers {coverage}, {coats} coat. Tiles and coverings include a {waste}% cutting allowance.', other: 'One litre of paint covers {coverage}, {coats} coats. Tiles and coverings include a {waste}% cutting allowance.' }, 'en'), p),
  printedOn: 'Printed {date}',
  stepRates: 'change the estimate rates',
  // lib/plan-export/print-popup.ts: the three new sheets
  popupBlockedEstimate: 'Pop-ups are blocked — allow pop-ups for this site to print the estimate.',
  popupBlockedShopping: 'Pop-ups are blocked — allow pop-ups for this site to print the shopping list.',
  popupBlockedCutouts: 'Pop-ups are blocked — allow pop-ups for this site to print the cut-outs.',
  printFailedEstimate: 'Couldn’t print the estimate. Close some tabs and try again.',
  printFailedShopping: 'Couldn’t print the shopping list. Close some tabs and try again.',
  printFailedCutouts: 'Couldn’t print the cut-outs. Close some tabs and try again.',
  loadFailedEstimate: 'Couldn’t load what printing the estimate needs. Check your connection and try again.',
  loadFailedShopping: 'Couldn’t load what printing the shopping list needs. Check your connection and try again.',
  loadFailedCutouts: 'Couldn’t load what printing the cut-outs needs. Check your connection and try again.',
  // panels/shopping-list-panel.tsx, lib/shopping-list.ts
  shoppingTitle: 'Shopping list',
  shoppingIntro: 'Room by room, with prices. Ticks and notes stay on this device, apart from the house.',
  shoppingTourNote: 'Ticks and notes aren’t kept while you look round a shared house.',
  notPlaced: 'Not placed yet',
  /** bought, count: whole numbers of items in one room. */
  groupProgress: '{bought} of {count} bought',
  garden: 'Garden',
  /** name: an item's name. */
  boughtItem: 'Bought: {name}',
  noteFor: 'Note for {name}',
  notePlaceholder: 'Note',
  /** total, bought, left: amounts of money. */
  shoppingTotals: 'Total {total}. Bought {bought}, still to buy {left}.',
  copyText: 'Copy as text',
  copied: 'Shopping list copied.',
  copyFailed: 'Couldn’t copy the shopping list. Try Print instead.',
  marksNotStored: 'Couldn’t keep that tick or note: this browser’s storage is full or blocked. It stays on screen until you leave.',
  /** In a list of what a backup restore couldn't store, like "custom sets". */
  failedShoppingList: 'shopping list ticks and notes',
  nothingToBuy: 'Nothing in the house yet.',
  listTitle: 'Shopping list: {house}',
  colItem: 'Item',
  colPrice: 'Price',
  colBought: 'Bought',
  colNote: 'Note',
  // panels/cutouts-print-button.tsx, lib/plan-export/cutouts.ts
  cutoutsButton: 'Print furniture cut-outs',
  cutoutsHintSelected: 'Prints the selected items’ footprints at this scale, to cut out and lay on the printed plan.',
  cutoutsHintAll: 'Prints the footprint of every item on the printed floors at this scale, to cut out and lay on the printed plan.',
  cutoutsNone: 'There’s no furniture to cut out on the printed floors.',
  cutoutsTitle: 'Furniture cut-outs: {house}',
  cutoutsIntro: 'Print at 100% and cut along the dashed lines.',
  /** real: "1 m" or "5'"; scale: "1:50"; length: "20 mm" or "0.79 in". */
  cutoutsCheck: 'Check the print: this bar is {real} at {scale}, {length} on paper.',
  /** scale: "1:100", the plan's scale as shrunk. */
  cutoutsShrunk: 'The plan doesn’t fit the paper at this scale and prints shrunk to about {scale}. These cut-outs are shrunk the same way, so they match the printed plan.',
  /** names: a list of item names. */
  cutoutsTooBig: 'Too big for the page at this scale: {names}.',
} as const;
