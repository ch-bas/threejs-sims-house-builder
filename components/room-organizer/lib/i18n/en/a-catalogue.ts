import { plural, type MessageParams } from '../core';

const count = (p: MessageParams): number => Number(p.count);

/** The catalogue strip and panel, the camera menu, garden surfaces (#1039). */
export const aCatalogue = {
  securityCameras: 'Security Cameras',
  catalogue: 'Catalogue',
  catalogueSelection: 'Catalogue Selection',
  all: 'All',
  previous: 'Previous',
  next: 'Next',
  showCatalogue: 'Show catalogue',
  hideCatalogue: 'Hide catalogue',
  overBudget: 'Over budget',
  stripTileHint:
    '{item} — {price}. Click to pick it up and click again to place it, drag it onto the view, or press Enter to place and position it with the keyboard.',
  panelTileHint:
    '{item} — click to pick it up and click again to place it, drag it onto the view, or press Enter to place and position it with the keyboard',
  /** The camera menu's count: "1 model", "3 models". */
  modelCount: (p: MessageParams): string => `${count(p)} model${count(p) > 1 ? 's' : ''}`,
  cameraTypeHint: '{type} camera — {blurb} ({models})',
  typeCamera: '{type} Camera',
  example: ' · e.g. {model}',
  dropsOnWall: 'Drops on the nearest wall · switch the exact model in its panel',
  cctvDome: 'Dome',
  cctvBullet: 'Bullet',
  cctvPTZ: 'PTZ',
  cctvIndoor: 'Indoor',
  cctvBattery: 'Battery',
  itemCount: (p: MessageParams): string => plural(count(p), { one: '{count} item', other: '{count} items' }, 'en'),
  searchFurniture: 'Search furniture',
  searchPlaceholder: 'Search furniture…',
  noMatch: 'No items match this filter.',
  tryBroader: 'Try a broader category or clear the search.',
  panelHint: 'Click to pick up, then click to place · drag onto the view · Enter to place with the keyboard',
  /** `{surface}`: the garden surface's name ("Timber deck"). */
  dragToLay: (p: MessageParams): string => `Drag outside the house to lay ${String(p.surface).toLowerCase()}`,
  dragToLayEsc: (p: MessageParams): string => `Drag outside the house to lay ${String(p.surface).toLowerCase()} · Esc to stop`,
  stopLaying: 'Stop laying garden surfaces',
  done: 'Done',
  gardenSurfaces: 'Garden surfaces',
  layGround: 'Lay a garden surface',
  dragRectangle: 'Drag a rectangle on the 2D plan, outside the house.',
  groundsFull: 'A lot holds at most {max} garden surfaces.',
  groundsIntro: 'Lay a patio, a gravel drive, a deck or a lawn on the lot around the house.',
  groundsOnLot: 'Garden surfaces on the lot',
  groundKind: '{label}: kind',
  /** `{reason}` comes from the garden rules. */
  groundNotShown: ' · not shown: {reason}',
  removeGround: 'Remove {label}',
} as const;
