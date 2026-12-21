/**
 * Exported plans (#1047): the SVG sheet, the print-to-scale document, the
 * blueprint and the print popups. The DXF stays English (CAD), and house,
 * storey and room names are written as stored.
 */
import { plural, type MessageParams } from '../core';

const items = (p: MessageParams): string => plural(Number(p.count), { one: '{count} item', other: '{count} items' }, 'en');

export const exports = {
  // The item schedule (SVG and print).
  scheduleTitle: 'Item schedule',
  scheduleItem: 'Item',
  scheduleSizeMetric: 'W × D × H (m)',
  scheduleSizeImperial: 'W × D × H',
  scheduleQty: 'Qty',
  schedulePrice: 'Price',
  scheduleTotal: 'Total',
  /** The north arrow's letter. */
  north: 'N',
  // Print to scale.
  printTitle: '{title} — Floor plan',
  allFloors: '{house} — All floors',
  floorOfFloors: '{floor} ({index} of {count})',
  itemsDrawn: items,
  itemsDrawnOmitted: (p: MessageParams): string => `${items(p)} (${p.omitted} outside the walls left off)`,
  project: 'Project',
  floor: 'Floor',
  footprint: 'Footprint',
  scale: 'Scale',
  date: 'Date',
  drawnBy: 'Drawn by',
  // The blueprint.
  blueprintTitle: '{title} — Blueprint',
  planImage: 'Floor plan',
  blueprintSubtitle: (p: MessageParams): string => `${p.size} · ${items(p)} · ${p.cost}`,
  statistics: 'Statistics',
  statItems: 'Items: {count}',
  statFloorArea: 'Floor area: {area}',
  statFootprint: 'Furniture footprint: {area}',
  statCost: 'Cost: {cost}',
  byCategory: 'By category',
  categoryCount: '{category}: {count}',
  byZone: 'By zone',
  zoneLine: (p: MessageParams): string => `${p.zone}: ${items(p)} · ${p.cost} · ${p.area}`,
  offThePlan: 'Off the plan (too far out to draw)',
  outsideTheWalls: '{icon} {item}: {distance} outside the walls',
} as const;
