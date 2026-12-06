'use client';

import { useRoomEditor } from '../contexts';
import { useExploring, useNotWhileExploring } from '../hooks/use-exploring';
import { useT } from '../hooks/use-t';
import { formatNumber } from '../lib/format';
import { itemLabel } from '../lib/i18n/names';
import { isStackable, restingParent, restLevelIndex, surfaceLevels } from '../lib/stacking';
import type { FurnitureItem } from '../lib/types';

/**
 * Free stacking (#1115), in a small item's popover: the surface it stands
 * on with a way down to the floor, or where it can go. Standing somewhere
 * is geometry, so a lock stops the button like Centre; EXPLORE does too.
 */
export function ItemRestRow({ item }: { item: FurnitureItem }): JSX.Element | null {
  const t = useT();
  const { actions, activeFloor } = useRoomEditor();
  const exploring = useExploring();
  const notWhileExploring = useNotWhileExploring();
  if (!isStackable(item) || !item.position) return null;
  const parent = restingParent(item, activeFloor.items);
  if (!parent) {
    return (
      <div className="pc-blurb" style={{ fontSize: 10, lineHeight: 1.3 }}>
        {t('stacking.surfaceHint')}
      </div>
    );
  }
  const levels = surfaceLevels(parent).length;
  const level = restLevelIndex(item, levels);
  const surface = itemLabel(parent);
  const off = exploring || item.locked === true;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
        <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {level < levels - 1 ? t('stacking.restsOnShelf', { surface, number: formatNumber(level + 1) }) : t('stacking.restsOn', { surface })}
        </span>
        <button
          type="button"
          className="pc-tile"
          style={{ flexShrink: 0, height: 26, padding: '0 10px', borderRadius: 8, fontSize: 11, fontWeight: 600, ...(off ? { opacity: 0.45 } : {}) }}
          disabled={off}
          {...(off ? { title: exploring ? notWhileExploring : t('aItem.lockedMove') } : {})}
          onClick={() => actions.setRest(item.id, null)}
        >
          {t('stacking.putOnFloor')}
        </button>
      </div>
      <div className="pc-blurb" style={{ fontSize: 10, lineHeight: 1.3 }}>
        {t('stacking.floorHint')}
      </div>
    </div>
  );
}
