'use client';

import { useEffect, useMemo, useRef } from 'react';
import {
  announce,
  announceSettled,
  cancelSettledAnnouncement,
  describeGroupTurn,
  describeLock,
  describePlacement,
  withdrawAnnouncement,
} from '../lib/announce';
import { collisionMessage } from '../lib/collision-reason';
import { itemLabel } from '../lib/i18n/names';
import { storeyHeight } from '../lib/storeys';
import { entrancePlanOutline } from '../lib/street';
import { useEvent } from './use-event';
import { layoutStore } from './use-layout-store';
import type { KeyboardShortcutHandlers } from './use-keyboard-shortcuts';
import type { KeepOutRect } from '../lib/geometry';

export type AnnouncedKeys = Pick<KeyboardShortcutHandlers, 'moveItem' | 'rotateItem' | 'rotateItemBy' | 'toggleLock'>;

export interface UseAnnouncedKeysOptions {
  /** The active storey's keep-out, for the collision the line names. */
  keepOut: readonly KeepOutRect[];
  /** The selected item on this storey: a line still waiting goes with it. */
  selectedItemId: string | null;
  allSelectedIds: ReadonlySet<string>;
  nudgeItem: (id: string, x: number, z: number) => void;
  /** False when nothing turned. */
  rotateItem: (id: string) => boolean;
  rotateItemBy: (id: string, radians: number) => void;
  toggleLock: (id: string) => void;
}

/**
 * Keyboard edits say what they did in the status line (#929); a pointer drag
 * stays silent. The lines are read when the keys settle, from the house as
 * it is then, and go with the selection.
 */
export function useAnnouncedKeys({
  keepOut,
  selectedItemId,
  allSelectedIds,
  nudgeItem,
  rotateItem: rotateItemHandler,
  rotateItemBy: rotateItemByHandler,
  toggleLock,
}: UseAnnouncedKeysOptions): AnnouncedKeys {
  const announcePlacement = useEvent((id: string) => {
    announceSettled(() => {
      const { layout: house, activeFloorIndex: index } = layoutStore.getState();
      const floor = house.floors[index];
      const item = floor?.items.find((entry) => entry.id === id);
      if (!floor || !item) return '';
      const collision = collisionMessage(item, floor.items, house.width, house.height, {
        keepOut,
        interiorWalls: floor.interiorWalls,
        storeyHeight: storeyHeight(floor),
      });
      const where = { width: house.width, height: house.height, cutout: house.cutout, porch: entrancePlanOutline(house, index), floorIndex: index, sunSite: house.sunSite ?? null };
      return describePlacement(item, where, collision);
    }, { tag: 'placement' });
  });
  // A turn of a multi-selection says how many turned (and how many locked
  // ones stayed), as Lock does; a held R adds its steps up.
  const groupTurnRef = useRef(0);
  const announceGroupTurn = useEvent((ids: ReadonlySet<string>, radians: number) => {
    groupTurnRef.current += radians;
    announceSettled(() => {
      const degrees = (groupTurnRef.current * 180) / Math.PI;
      groupTurnRef.current = 0;
      const { layout: house, activeFloorIndex: index } = layoutStore.getState();
      const members = (house.floors[index]?.items ?? []).filter((entry) => ids.has(entry.id));
      const locked = members.filter((entry) => entry.locked).length;
      return describeGroupTurn(members.length - locked, degrees, locked);
    }, { tag: 'placement' });
  });
  // What a placement or lock line describes goes with the selection: a line
  // still waiting, or still in the region, would talk about what isn't.
  useEffect(() => {
    cancelSettledAnnouncement();
    groupTurnRef.current = 0;
    withdrawAnnouncement((tag) => tag === 'placement' || tag === 'lock');
  }, [selectedItemId]);
  return useMemo(
    () => ({
      moveItem: (id: string, x: number, z: number) => {
        nudgeItem(id, x, z);
        announcePlacement(id);
      },
      rotateItem: (id: string) => {
        const group = allSelectedIds.size > 1 && allSelectedIds.has(id) ? new Set(allSelectedIds) : null;
        if (!rotateItemHandler(id)) return;
        if (group) announceGroupTurn(group, Math.PI / 2);
        else announcePlacement(id);
      },
      rotateItemBy: (id: string, radians: number) => {
        const group = allSelectedIds.size > 1 && allSelectedIds.has(id) ? new Set(allSelectedIds) : null;
        const before = layoutStore.getState();
        rotateItemByHandler(id, radians);
        // A refusal (a lock) changes nothing and has its own notice.
        if (layoutStore.getState().layout === before.layout) return;
        if (group) announceGroupTurn(group, radians);
        else announcePlacement(id);
      },
      toggleLock: (id: string) => {
        const before = layoutStore.getState().layout;
        toggleLock(id);
        const { layout: house, activeFloorIndex: index } = layoutStore.getState();
        if (house === before) return;
        const items = house.floors[index]?.items ?? [];
        const item = items.find((entry) => entry.id === id);
        if (!item) return;
        const count = allSelectedIds.size > 1 && allSelectedIds.has(id) ? allSelectedIds.size : 1;
        announce(describeLock(itemLabel(item), count, item.locked === true), { tag: 'lock' });
      },
    }),
    [nudgeItem, rotateItemHandler, rotateItemByHandler, toggleLock, allSelectedIds, announcePlacement, announceGroupTurn]
  );
}
