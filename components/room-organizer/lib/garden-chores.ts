/**
 * The garden's chores (#1121, #1122): where a walker stands to build the
 * snowman in winter, to water a bed and to pick a ripe vegetable patch.
 * Spots like any other (`NeedSpot`), tagged with their chore, so the walk
 * offers one only while the garden wants it (hooks/garden-store): a
 * snowman in winter, a thirsty bed, a ripe crop. Watering and the snowman
 * are pastimes (the fun need); picking is for the hungry, who then carry
 * the harvest to the stove to cook it: picking itself fills no one, the
 * cooking and the meal do. Pure.
 */

import type { NeedSpot } from './npc-needs';
import type { FurnitureItem } from './types';

/** What a walker does in the garden, or carries from it: cooking is the harvest's next stop. */
export type GardenChore = 'snowman' | 'water' | 'harvest' | 'cook';

/** Beds a walker waters (#1122). */
export const WATERED_TYPES: ReadonlySet<string> = new Set(['vegetable-patch', 'flowerbed']);
/** Beds that yield a harvest (#1122). */
export const HARVEST_TYPES: ReadonlySet<string> = new Set(['vegetable-patch']);
/** Where a harvest is cooked (#1122). */
export const COOK_TYPES: ReadonlySet<string> = new Set(['stove', 'oven-tower']);

/** How far off a bed's or the snowman's edge a walker stands (m). */
const STAND_GAP = 0.35;

/**
 * Every chore spot of the items: in front of and behind a snowman, a bed
 * and a vegetable patch (one spot per side and chore). Build with the
 * floor's other spots, not per frame.
 */
export function gardenChoreSpots(items: readonly FurnitureItem[]): NeedSpot[] {
  const spots: NeedSpot[] = [];
  for (const item of items) {
    if (!item.position) continue;
    const chores: Array<{ care: Exclude<GardenChore, 'cook'>; need: NeedSpot['need'] }> = [];
    if (item.type === 'snowman') chores.push({ care: 'snowman', need: 'fun' });
    if (WATERED_TYPES.has(item.type)) chores.push({ care: 'water', need: 'fun' });
    if (HARVEST_TYPES.has(item.type)) chores.push({ care: 'harvest', need: 'hunger' });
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
