import { CEILING_LIGHT_TYPE, DOUBLE_SOCKET_TYPE, LIGHT_SWITCH_TYPE, SOCKET_MOUNT_Y, SOCKET_TYPE, SWITCH_MOUNT_Y } from './electrical-types';
import { windowSillHeight } from './street';
import { FLOOR_HEIGHT_METERS, type FurnitureItem } from './types';

// Catalogue II (#1033): the kitchen, bathroom and utility pieces that hang on a wall.
const CATALOG_II_KITCHEN_HUNG = ['cooker-hood', 'wall-cupboard', 'towel-rail', 'mirror-cabinet', 'radiator', 'boiler'] as const;

/**
 * Hung items (#376, #470): decor that hangs on a wall, and the pendant light
 * that hangs from the ceiling, above the floor rather than standing on it.
 * Their mesh builders read the hanging heights below, so the mesh and every
 * other layer — collision, the walker, the 2D draw order, the 3D selection
 * outline — agree through `mountBand` (#471).
 */
const HUNG_TYPES: ReadonlySet<string> = new Set([
  'painting',
  'mirror',
  'wall-shelf',
  'wall-clock',
  'curtains',
  'pendant-light',
  'ceiling-fan',
  // Catalogue II (#1033)
  ...CATALOG_II_KITCHEN_HUNG,
  // Catalogue II (#1035)
  'chandelier',
  'wall-light',
  // The electrical fittings (#1112): flush on a wall, or on the ceiling.
  SOCKET_TYPE,
  DOUBLE_SOCKET_TYPE,
  LIGHT_SWITCH_TYPE,
  CEILING_LIGHT_TYPE,
  // #1114
  'grab-rail',
  // #1121
  'wreath',
]);

// Catalogue II (#1033): hung pieces as solid as a cupboard, which the player
// and the walkers bump into where they hang lower than a head. Wall decor,
// the towel rail, the radiator and the mirror cabinet stay walk-through.
const SOLID_HUNG_TYPES: ReadonlySet<string> = new Set(['wall-cupboard', 'cooker-hood', 'boiler']);

/** Whether a hung item is a solid box someone walking can bump into (#1033). */
export function isSolidHung(type: string): boolean {
  return SOLID_HUNG_TYPES.has(type);
}

/** Whether an item hangs above the floor (on a wall or from the ceiling). */
export function isWallHung(type: string): boolean {
  return HUNG_TYPES.has(type);
}

/** Whether an item hangs from the ceiling rather than on a wall. */
export function isCeilingHung(type: string): boolean {
  return type === 'pendant-light' || type === 'ceiling-fan' || type === 'chandelier' || type === CEILING_LIGHT_TYPE;
}

/** Vertical extent of an item's mesh above its floor, in metres. */
export interface MountBand {
  bottom: number;
  top: number;
}

// Hanging heights above the floor on a storey tall enough for them; on a
// low one `fitHungDecor` lowers them (#610). The builders in
// three/builders/builders-decor.ts read them through it.
export const PAINTING_MOUNT_Y = 0.8;
export const MIRROR_MOUNT_Y = 0.4;
export const WALL_CLOCK_MOUNT_Y = 1.25;
export const WALL_SHELF_MOUNT_Y = 1.1;
/** The shelf's brackets hang below the board; its ornaments stand on it. */
export const WALL_SHELF_BRACKET_DROP = 0.11;
export const WALL_SHELF_ORNAMENT_RISE = 0.22;
// Catalogue II (#1033). The hood's canopy hangs 65 cm over a 90 cm hob, the
// wall cupboard 55 cm over a worktop, the mirror cabinet clear of a vanity's
// taps; the radiator's valves and the boiler's pipes drop below the body.
export const COOKER_HOOD_MOUNT_Y = 1.55;
/** The hood's canopy: under a low ceiling the chimney shortens first, then the canopy drops. */
export const COOKER_HOOD_CANOPY = 0.24;
export const WALL_CUPBOARD_MOUNT_Y = 1.45;
export const TOWEL_RAIL_MOUNT_Y = 0.6;
export const MIRROR_CABINET_MOUNT_Y = 1.2;
export const RADIATOR_MOUNT_Y = 0.15;
export const RADIATOR_VALVE_DROP = 0.08;
export const BOILER_MOUNT_Y = 1.35;
export const BOILER_PIPE_DROP = 0.15;
/** #1114: a grab rail's bar at about the height of a hand pushing up from a seat. */
export const GRAB_RAIL_MOUNT_Y = 0.8;
/** Curtain panels hang from just under the rod for 95 % of the item height. */
export const CURTAIN_PANEL_TOP_OFFSET = 0.06;
export const CURTAIN_PANEL_FRACTION = 0.95;
/** Catalogue II (#1035): a wall light's backplate starts this high, its shade at eye height and above. */
export const WALL_LIGHT_MOUNT_Y = 1.65;

/**
 * How far a pendant light drops from the ceiling (#470): its item height,
 * never more than the storey, so on a low storey it stops at the floor.
 */
function pendantDrop(item: Pick<FurnitureItem, 'height'>, storeyHeight: number = FLOOR_HEIGHT_METERS): number {
  return Math.max(0, Math.min(item.height, storeyHeight));
}

/** The pendant's shade fills this share of its drop, from the bottom up. */
export const PENDANT_SHADE_FRACTION = 0.18;
/** The bulb's centre sits this far up the shade. */
const PENDANT_BULB_RISE = 0.55;

/**
 * Height of a pendant's bulb above its storey's floor (#470): the drawn bulb
 * and the light it casts share this point.
 */
export function pendantBulbY(item: { height: number }, storeyHeight: number): number {
  const drop = pendantDrop(item, storeyHeight);
  return storeyHeight - drop + drop * PENDANT_SHADE_FRACTION * PENDANT_BULB_RISE;
}

/** Wall decor stops this far below the ceiling of its storey (#610). */
export const HUNG_CEILING_CLEARANCE = 0.05;

/** Where a piece of wall decor hangs on its storey and how tall it is drawn (`fitHungDecor`). */
export interface FittedDecor {
  /** Height of the mount point above the floor (the curtain rod hangs from the item's top: 0). */
  mount: number;
  height: number;
}

/** A decor type's authored mount point, and what its mesh reaches below and above the mount + height. */
const DECOR_MOUNTS: Readonly<Record<string, { mount: number; below: number; above: number }>> = {
  painting: { mount: PAINTING_MOUNT_Y, below: 0, above: 0 },
  mirror: { mount: MIRROR_MOUNT_Y, below: 0, above: 0 },
  'wall-clock': { mount: WALL_CLOCK_MOUNT_Y, below: 0, above: 0 },
  // #1121: a wreath hangs where a clock would.
  wreath: { mount: WALL_CLOCK_MOUNT_Y, below: 0, above: 0 },
  'wall-shelf': { mount: WALL_SHELF_MOUNT_Y, below: WALL_SHELF_BRACKET_DROP, above: WALL_SHELF_ORNAMENT_RISE },
  curtains: { mount: 0, below: 0, above: 0 },
  // Catalogue II (#1033)
  'cooker-hood': { mount: COOKER_HOOD_MOUNT_Y, below: 0, above: 0 },
  'wall-cupboard': { mount: WALL_CUPBOARD_MOUNT_Y, below: 0, above: 0 },
  'towel-rail': { mount: TOWEL_RAIL_MOUNT_Y, below: 0, above: 0 },
  'mirror-cabinet': { mount: MIRROR_CABINET_MOUNT_Y, below: 0, above: 0 },
  radiator: { mount: RADIATOR_MOUNT_Y, below: RADIATOR_VALVE_DROP, above: 0 },
  boiler: { mount: BOILER_MOUNT_Y, below: BOILER_PIPE_DROP, above: 0 },
  // Catalogue II (#1035)
  'wall-light': { mount: WALL_LIGHT_MOUNT_Y, below: 0, above: 0 },
  // The electrical fittings (#1112).
  [SOCKET_TYPE]: { mount: SOCKET_MOUNT_Y, below: 0, above: 0 },
  [DOUBLE_SOCKET_TYPE]: { mount: SOCKET_MOUNT_Y, below: 0, above: 0 },
  [LIGHT_SWITCH_TYPE]: { mount: SWITCH_MOUNT_Y, below: 0, above: 0 },
  // #1114
  'grab-rail': { mount: GRAB_RAIL_MOUNT_Y, below: 0, above: 0 },
};

/**
 * Wall decor fitted under its storey's ceiling (#610), as
 * `fitOpeningToStorey` fits doors and windows (#277): on a low storey the
 * mount point drops first (never below the floor), then anything still too
 * tall is cut down. A classic 3 m storey is unchanged for every catalog
 * item. The mesh builders and `mountBand` both read this.
 */
export function fitHungDecor(
  item: Pick<FurnitureItem, 'type' | 'height'>,
  storeyHeight: number = FLOOR_HEIGHT_METERS
): FittedDecor {
  // Catalogue II (#1033): the hood keeps its canopy over the hob and loses
  // chimney first; only a ceiling too low for the canopy brings it down.
  if (item.type === 'cooker-hood') return fitCookerHood(item.height, storeyHeight);
  const spec = Object.hasOwn(DECOR_MOUNTS, item.type) ? DECOR_MOUNTS[item.type] : undefined;
  if (!spec) return { mount: 0, height: item.height };
  const ceiling = storeyHeight - HUNG_CEILING_CLEARANCE;
  const mount = Math.max(spec.below, Math.min(spec.mount, ceiling - item.height - spec.above));
  const height = Math.max(0, Math.min(item.height, ceiling - mount - spec.above));
  return { mount, height };
}

/** The cooker hood's fit (#1033): canopy at its mount, chimney up to the ceiling clearance. */
function fitCookerHood(itemHeight: number, storeyHeight: number): FittedDecor {
  const ceiling = storeyHeight - HUNG_CEILING_CLEARANCE;
  const canopy = Math.min(COOKER_HOOD_CANOPY, itemHeight);
  const mount = Math.max(0, Math.min(COOKER_HOOD_MOUNT_Y, ceiling - canopy));
  const height = Math.max(0, Math.min(itemHeight, ceiling - mount));
  return { mount, height };
}

/**
 * Where an item's mesh sits vertically: wall-hung decor at its hanging
 * height, a pendant light down from the ceiling of a storey `storeyHeight`
 * tall, a window from its sill, anything else from the floor up.
 */
export function mountBand(
  item: Pick<FurnitureItem, 'type' | 'height' | 'sillHeight'>,
  storeyHeight: number = FLOOR_HEIGHT_METERS
): MountBand {
  const { height } = item;
  switch (item.type) {
    case 'painting':
    case 'mirror':
    case 'wall-clock':
    // Catalogue II (#1035)
    case 'wall-light':
    // The electrical fittings (#1112)
    case SOCKET_TYPE:
    case DOUBLE_SOCKET_TYPE:
    case LIGHT_SWITCH_TYPE:
    // #1114
    case 'grab-rail':
    // #1121
    case 'wreath': {
      const fitted = fitHungDecor(item, storeyHeight);
      return { bottom: fitted.mount, top: fitted.mount + fitted.height };
    }
    case 'wall-shelf': {
      const fitted = fitHungDecor(item, storeyHeight);
      return {
        bottom: fitted.mount - WALL_SHELF_BRACKET_DROP,
        top: fitted.mount + fitted.height + WALL_SHELF_ORNAMENT_RISE,
      };
    }
    case 'curtains': {
      const fitted = fitHungDecor(item, storeyHeight);
      return {
        bottom: Math.max(0, fitted.height * (1 - CURTAIN_PANEL_FRACTION) - CURTAIN_PANEL_TOP_OFFSET),
        top: fitted.height,
      };
    }
    // Catalogue II (#1033): the body at its mount, valves or pipes below it.
    case 'cooker-hood':
    case 'wall-cupboard':
    case 'towel-rail':
    case 'mirror-cabinet':
    case 'radiator':
    case 'boiler': {
      const fitted = fitHungDecor(item, storeyHeight);
      const below = item.type === 'radiator' ? RADIATOR_VALVE_DROP : item.type === 'boiler' ? BOILER_PIPE_DROP : 0;
      return { bottom: fitted.mount - below, top: fitted.mount + fitted.height };
    }
    // A ceiling fan hangs from its downrod the way a pendant hangs from its cord (#621).
    case 'pendant-light':
    case 'ceiling-fan':
    // Catalogue II (#1035): the chandelier hangs from its chain the same way.
    case 'chandelier':
    // A ceiling light point (#1112) is a flush fitting: its height is its whole drop.
    case CEILING_LIGHT_TYPE:
      return { bottom: storeyHeight - pendantDrop(item, storeyHeight), top: storeyHeight };
    case 'window': {
      const sill = windowSillHeight(item);
      return { bottom: sill, top: sill + height };
    }
    default:
      return { bottom: 0, top: height };
  }
}
