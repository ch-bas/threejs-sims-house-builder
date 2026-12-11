import { useCallback } from 'react';
import { useRoomEditor } from '../contexts';
import { notifyRefusedOnce } from '../lib/editor-notices';
import { halfWallRefusalIn } from '../lib/wall-edit';
import type { FurnitureItem } from '../lib/types';

/**
 * `refused(item, patch)` for the size, sill and type controls of a door,
 * window or camera (#1178): true, with the reason and the cue, when the
 * change would make it rise above the half wall it sits in. The reducer
 * refuses the same (`halfWallRefusal`); a slider held on it says so once.
 */
export function useHalfWallGuard(): (item: FurnitureItem, patch: Partial<FurnitureItem>) => boolean {
  const { layout, playCue } = useRoomEditor();
  return useCallback(
    (item: FurnitureItem, patch: Partial<FurnitureItem>) => {
      // Absent in panel tests that mock the editor without a house.
      if (!layout) return false;
      const refusal = halfWallRefusalIn(item, { ...item, ...patch } as FurnitureItem, layout);
      if (refusal === null) return false;
      notifyRefusedOnce(refusal, playCue);
      return true;
    },
    [layout, playCue]
  );
}
