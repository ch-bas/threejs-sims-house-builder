import { collisionReason, type CollisionContext, type CollisionReason } from './geometry';
import { t } from './i18n';
import { itemLabel } from './i18n/names';
import type { FurnitureItem } from './types';

/** The sentence for a reason. The rules live in `collisionReason`, the wording here (#627). */
export function describeCollision(reason: CollisionReason, items: readonly FurnitureItem[]): string {
  switch (reason.kind) {
    case 'bounds':
      return t('refusals.collisionBounds');
    case 'building':
      return t('refusals.collisionBuilding');
    case 'porch':
      return t('refusals.collisionPorch');
    case 'stairwell':
      return t('refusals.collisionStairwell');
    case 'partition':
      return t('refusals.collisionPartition');
    case 'halfWall':
      return t('halfWalls.decorAbove');
    case 'post':
      return t('extensions.collisionPost');
    case 'item': {
      const other = items.find((candidate) => candidate.id === reason.id);
      return other ? t('refusals.collisionItem', { item: itemLabel(other) }) : t('refusals.collisionAnotherItem');
    }
  }
}

/** Why `item` shows red, as a sentence; null when it stands clear. */
export function collisionMessage(
  item: FurnitureItem,
  items: readonly FurnitureItem[],
  roomWidth: number,
  roomDepth: number,
  context: CollisionContext = {}
): string | null {
  const reason = collisionReason(item, items, roomWidth, roomDepth, context);
  return reason && describeCollision(reason, items);
}
