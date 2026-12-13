import { isLowProfile, isTabletopType } from './geometry';
import { isWallHung } from './mount-band';
import { isWallMounted } from './opening-snap';
import type { FurnitureItem } from './types';

/**
 * Vertical layer of an item on the 2D plan (#286), bottom to top. Mirrors the
 * collision layer model in lib/geometry: items carry no elevation, so the
 * layer is read from the type family and the catalogue height.
 *
 * - `low-profile`: at or under LOW_PROFILE_MAX_HEIGHT (rugs, stepping stones)
 *   — goes UNDER everything else by design.
 * - `floor`: ordinary floor-standing furniture.
 * - `tabletop`: small items that sit ON a surface (computer on a desk, lamp on
 *   a nightstand), so they paint over the surface beneath them.
 * - `hung`: wall-hung decor (painting, mirror, shelf, clock, curtains) — it
 *   hangs above the furniture it shares a footprint with (#376).
 * - `wall`: wall-plane items (doors, windows, cameras) — on top, so a cabinet
 *   flush under a window never hides the opening mark.
 */
export type PlanLayer = 'low-profile' | 'floor' | 'tabletop' | 'hung' | 'wall';

const LAYER_RANK: Record<PlanLayer, number> = {
  'low-profile': 0,
  floor: 1,
  tabletop: 2,
  hung: 3,
  wall: 4,
};

export function planLayer(item: Pick<FurnitureItem, 'type' | 'height'> & Partial<Pick<FurnitureItem, 'restsOn' | 'sitsOn'>>): PlanLayer {
  if (isWallMounted(item.type)) return 'wall';
  if (isWallHung(item.type)) return 'hung';
  // Free stacking (#1115): what stands on a surface paints over it.
  if (item.restsOn !== undefined) return 'tabletop';
  // A placed person on a seat (#1216) paints over it, and a click picks the person first.
  if (item.sitsOn !== undefined) return 'tabletop';
  // Tabletop before low-profile: a flat tabletop item (books, a tray) still
  // belongs ABOVE its desk, not under the rug layer.
  if (isTabletopType(item.type)) return 'tabletop';
  if (isLowProfile(item)) return 'low-profile';
  return 'floor';
}

// Catalogue II (#1033): wall units over a worktop or hob. Plans draw them
// as dashed see-through outlines, the architects' convention for what is
// overhead, and a click goes to the floor piece under them first.
const OVERHEAD_UNIT_TYPES: ReadonlySet<string> = new Set(['cooker-hood', 'wall-cupboard', 'boiler', 'mirror-cabinet']);

/** Whether the plan draws an item as an overhead unit: a dashed outline, no fill (#1033). */
export function isOverheadUnit(type: string): boolean {
  return OVERHEAD_UNIT_TYPES.has(type);
}

/**
 * The order the 2D plan paints items in, bottom layer first, so a rug added
 * after the sofa it sits under is still drawn beneath it. Ties keep the array
 * index (a stable sort), so items within one layer overdraw in placement
 * order exactly as before. Hit-testing walks the same list in reverse, and
 * the SVG / DXF exporters emit it, so what is on top on screen is what a
 * click picks and what the export stacks last.
 *
 * Generic over the element type so callers holding a narrowed item type
 * (e.g. plan-export's PlacedItem) keep it.
 */
export function planDrawOrder<T extends Pick<FurnitureItem, 'type' | 'height'> & Partial<Pick<FurnitureItem, 'restsOn' | 'sitsOn'>>>(items: readonly T[]): T[] {
  return items
    .map((item, index) => ({ item, index, rank: LAYER_RANK[planLayer(item)] }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((entry) => entry.item);
}
