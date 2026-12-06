import { useCallback, useEffect } from 'react';
import { getShownMode, readModeStamp, readStoredModeChoice, setShownMode } from '../lib/career/mode-guard';
import { claimOnLoad, noteOtherTabSave } from '../lib/design-options';
import { notify, type RefusedCue } from '../lib/editor-notices';
import { t } from '../lib/i18n';
import { snapshotBeforeReplace } from '../lib/restore-point';
import { markLayoutLoaded } from './use-achievements';
import { useLayoutPersistence, type SaveStatusStore } from './use-layout-persistence';
import { layoutStore } from './use-layout-store';
import type { LayoutActions } from './use-layout-state';
import type { SaveFlush } from '../lib/service-worker';
import type { RoomLayout } from '../lib/types';

export interface UseHouseLoadingOptions {
  layout: RoomLayout;
  actions: Pick<LayoutActions, 'applyLayout' | 'setActiveFloorIndex'>;
  commitHistoryNow: () => void;
  clearHistory: (baseline: RoomLayout) => void;
  /** Drops the selection, the selected wall and the distance points. */
  clearTransientSelection: () => void;
}

export interface HouseLoading {
  saveStatus: SaveStatusStore;
  remoteLayout: RoomLayout | null;
  clearRemoteLayout(): void;
  adoptRemoteLayout(): void;
  /** The shared house being toured (#722), once decoded. */
  tourHouse: RoomLayout | null;
  keepTourCopy(playCue: RefusedCue): void;
  leaveTour(): void;
  /** Save a change still waiting for the autosave now (#933). */
  flushSave(): SaveFlush;
}

const readActiveFloorIndex = (): number => layoutStore.getState().activeFloorIndex;

/**
 * The whole-house loads the editor makes on its own: the house the session
 * opens on (a share link's opens as a tour), a toured house kept (#722), and
 * another tab's save adopted (#123). Each follows the load rules: a restore point
 * and a history commit before a replacement, and loads earn nothing (#450).
 */
export function useHouseLoading({
  layout,
  actions,
  commitHistoryNow,
  clearHistory,
  clearTransientSelection,
}: UseHouseLoadingOptions): HouseLoading {
  const { saveStatus, remoteLayout, clearRemoteLayout, tourHouse, keepTourCopy, leaveTour, flushSave } = useLayoutPersistence({
    layout,
    activeFloorIndex: readActiveFloorIndex,
    onHydrate: useCallback(
      (saved: RoomLayout, floorIndex?: number) => {
        actions.applyLayout(saved);
        // This tab now shows the saved design option, if it is one (#1113).
        claimOnLoad(layoutStore.getState().layout.id ?? null);
        // A house that waited for its image opens on the storey it would
        // have without the edits made meanwhile (#936).
        if (floorIndex !== undefined) actions.setActiveFloorIndex(floorIndex);
        // The saved or shared house the session opens on earns nothing (#450).
        markLayoutLoaded();
        clearTransientSelection();
        // The store dispatch is synchronous, so this is the exact (normalised)
        // layout the next render shows — an explicit baseline (#354).
        clearHistory(layoutStore.getState().layout);
      },
      [actions, clearHistory, clearTransientSelection]
    ),
    // Keep a copy (#722), once the copy is saved: the rest of an ordinary
    // whole-house load. The persistence copied the stored house aside and
    // took its restore point first, and refuses when it can't.
    onKeepTourCopy: useCallback(
      (house: RoomLayout, copiedAside: boolean) => {
        commitHistoryNow();
        actions.applyLayout(house);
        markLayoutLoaded();
        clearTransientSelection();
        // The kept copy is the stamped mode's house now (#1036).
        // The save's stamp, else the mode chosen, else an existing player's home.
        setShownMode(readModeStamp() ?? readStoredModeChoice() ?? 'home');
        // The tour had nothing to undo, and an undo step back to the same
        // house would change nothing: the history starts at the copy.
        clearHistory(layoutStore.getState().layout);
        const name = house.name.trim() || t('notices.sharedHouseName');
        notify(
          copiedAside ? t('notices.keptTourCopyAside', { name }) : t('notices.keptTourCopy', { name }),
          'success'
        );
      },
      [actions, commitHistoryNow, clearHistory, clearTransientSelection]
    ),
  });

  // Adopt the snapshot another tab saved (#123). Deliberately a plain
  // applyLayout, not the hydrate path: it lands as a normal history entry, so
  // switching to the other tab's version is one Ctrl+Z away from being undone.
  const adoptRemoteLayout = useCallback(() => {
    if (!remoteLayout) return;
    snapshotBeforeReplace(layout);
    // An edit still in the debounce window keeps its own undo step (#555).
    commitHistoryNow();
    actions.applyLayout(remoteLayout);
    markLayoutLoaded();
    clearTransientSelection();
    clearRemoteLayout();
    // The other tab switched Game ⇄ Home builder (#1036): this tab now shows
    // that mode's house, and undo must not bring the other mode's back.
    const stamp = readModeStamp();
    if (stamp !== null && stamp !== getShownMode()) {
      setShownMode(stamp);
      clearHistory(layoutStore.getState().layout);
    }
  }, [remoteLayout, layout, actions, commitHistoryNow, clearHistory, clearTransientSelection, clearRemoteLayout]);

  // Design options (#1113): while another tab's save waits, no option attaches here.
  useEffect(() => noteOtherTabSave(remoteLayout !== null), [remoteLayout]);

  return { saveStatus, remoteLayout, clearRemoteLayout, adoptRemoteLayout, tourHouse, keepTourCopy, leaveTour, flushSave };
}
