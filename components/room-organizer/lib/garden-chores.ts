/**
 * The garden's chores (#1121): where a walker stands to build the snowman
 * in winter. Spots like any other (`NeedSpot`), tagged with their chore, so
 * the walk offers one only while the garden wants it (hooks/garden-store).
 * Building the snowman is a pastime (the fun need). Pure.
 */

import type { NeedSpot } from './npc-needs';
import type { FurnitureItem } from './types';

/** What a walker does in the garden. */
export type GardenChore = 'snowman';

/** How far off the snowman's edge a walker stands (m). */
const STAND_GAP = 0.35;

/**
 * Every chore spot of the items: in front of and behind a snowman. Build
 * with the floor's other spots, not per frame.
 */
export function gardenChoreSpots(items: readonly FurnitureItem[]): NeedSpot[] {
  const spots: NeedSpot[] = [];
  for (const item of items) {
    if (!item.position) continue;
    const chores: Array<{ care: GardenChore; need: NeedSpot['need'] }> = [];
    if (item.type === 'snowman') chores.push({ care: 'snowman', need: 'fun' });
    const rotation = item.rotation ?? 0;
    for (const { care, need } of chores) {
      for (const sign of [1, -1]) {
        const gap = sign * (item.depth / 2 + STAND_GAP);
        spots.push({
          key: `${item.id}:${care}:${sign > 0 ? 'front' : 'back'}`,
          itemId: item.id,
          itemType: item.type,
          need,
          x: item.position.x + Math.sin(rotation) * gap,
          z: item.position.z + Math.cos(rotation) * gap,
          heading: sign > 0 ? rotation + Math.PI : rotation,
          seatKey: null,
          care,
        });
      }
    }
  }
  return spots;
}
