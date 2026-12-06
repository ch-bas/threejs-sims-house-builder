/**
 * Which items "Check delivery" is offered for (#1109). Apart from the route
 * check (`lib/delivery-route`) so the item card can ask without loading it:
 * the check itself is loaded on the first press.
 */

import { isInsideBuilding, type FootprintBuilding } from './footprint';
import { isWallHung } from './mount-band';
import { isOpening, isWallMounted } from './opening-snap';
import type { FurnitureItem } from './types';

/** Items this small, every way, go through any door: no check is offered. */
export const DELIVERY_MIN_SIZE = 0.75;

/**
 * Whether "Check delivery" is offered for an item: placed inside the walls,
 * large, and carried in whole. Anything outside the walls is never carried
 * through the house.
 */
export function deliveryCandidate(item: FurnitureItem, footprint: FootprintBuilding): boolean {
  if (!item.position || item.category === 'outdoor') return false;
  if (!isInsideBuilding(footprint, item.position.x, item.position.z)) return false;
  if (item.type === 'stairs' || item.type === 'person' || item.type === 'pet' || item.type === 'column') return false;
  if (isOpening(item.type) || isWallMounted(item.type) || isWallHung(item.type)) return false;
  return Math.max(item.width, item.depth, item.height) >= DELIVERY_MIN_SIZE;
}
