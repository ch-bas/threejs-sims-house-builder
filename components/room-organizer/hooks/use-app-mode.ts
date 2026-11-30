import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useRoomEditor, useSelection } from '../contexts';
import { getAppMode, getShowAllTools, setAppMode, subscribeAppMode } from '../lib/career/app-mode';
import { hasParkedHouse, parkedHouseKey, parkHouse, readParkedHouse, settleParkedHouse } from '../lib/career/mode-houses';
import { categoryShown, catalogItemShown, toolShown, type ModeTool } from '../lib/career/mode-tools';
import { notify, notifyRefused } from '../lib/editor-notices';
import { t } from '../lib/i18n';
import { INITIAL_LAYOUT } from '../lib/initial-layout';
import { keepHouseAside } from '../lib/persistence';
import { resolvePlanImage } from '../lib/plan-image-ref';
import { openingHouseNow, snapshotBeforeReplace } from '../lib/restore-point';
import { safeGetItem } from '../lib/safe-storage';
import { isTourSession } from '../lib/tour-session';
import { markLayoutLoaded } from './use-achievements';
import { useEvent } from './use-event';
import { layoutStore } from './use-layout-store';
import type { AppMode } from '../lib/career/types';
import type { CatalogItem } from '../lib/types';

/** The chosen mode (#1036), or null on a first visit before the choice. */
export function useAppMode(): AppMode | null {
  return useSyncExternalStore(subscribeAppMode, getAppMode, () => null);
}

/** Game mode's "show every tool anyway" (#1028); true outside game mode. */
export function useShowAllTools(): boolean {
  return useSyncExternalStore(subscribeAppMode, getShowAllTools, () => true);
}

/** Whether a tool of the mode table shows (lib/career/mode-tools). */
export function useToolShown(tool: ModeTool): boolean {
  return toolShown(tool, useAppMode(), useShowAllTools());
}

/** One check for a panel with several tools of the table. */
export function useToolFilter(): (tool: ModeTool) => boolean {
  const mode = useAppMode();
  const all = useShowAllTools();
  return (tool) => toolShown(tool, mode, all);
}

/** Filters for the catalogue: which entries and categories show in this mode. */
export interface CatalogShown {
  item(entry: Pick<CatalogItem, 'category' | 'type' | 'isWiFiAccessPoint'>): boolean;
  category(key: string): boolean;
}

/** Filters for the catalogue: which entries and categories show in this mode (stable while the mode is). */
export function useCatalogShown(): CatalogShown {
  const mode = useAppMode();
  const all = useShowAllTools();
  return useMemo(
    () => ({
      item: (entry) => catalogItemShown(entry, mode, all),
      category: (key) => categoryShown(key, mode, all),
    }),
    [mode, all]
  );
}

/** After a switch, when the main save should hold the new house (debounced autosave + margin). */
const SETTLE_AFTER_MS = [4_000, 15_000] as const;

/**
 * Drops the shown mode's parked copy once the main save holds it
 * (lib/career/mode-houses): at start, and after each switch.
 */
export function useSettleParkedHouses(): void {
  const mode = useAppMode();
  useEffect(() => {
    if (mode === null || isTourSession()) return undefined;
    settleParkedHouse(mode);
    const timers = SETTLE_AFTER_MS.map((ms) => window.setTimeout(() => settleParkedHouse(mode), ms));
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [mode]);
}

/**
 * Switch Game ⇄ Home builder (#1036): the house on screen is kept as the
 * outgoing mode's house, and the other mode's house (or an empty lot, the
 * first time) opens through the whole-house load rules. Resolves whether it
 * switched; a refusal says why and changes nothing.
 */
export function useSwitchAppMode(): (next: AppMode) => Promise<boolean> {
  const { actions, history, playCue } = useRoomEditor();
  const { selectOnly } = useSelection();
  return useEvent(async (next: AppMode) => {
    const from = getAppMode() ?? 'home';
    if (from === next) {
      setAppMode(next);
      return true;
    }
    // A tour is someone else's house, shown read-only: no switch (the menu hides it too).
    if (isTourSession()) return false;
    if (openingHouseNow() !== null) {
      notifyRefused(t('careerMode.switchWhileOpening'), playCue);
      return false;
    }
    let incoming = readParkedHouse(next);
    if (incoming === null && hasParkedHouse(next)) {
      // Unreadable: kept as a recovered copy before the slot can be reused.
      const raw = safeGetItem(parkedHouseKey(next));
      if (raw !== null && keepHouseAside(raw) !== 'kept') {
        notifyRefused(t('careerMode.switchNoRoom'), playCue);
        return false;
      }
      notify(t('careerMode.otherHouseKeptAside'), 'info');
    }
    // Its floor-plan image first: the wait must not leave edits out of the parked copy.
    if (incoming !== null) incoming = await resolvePlanImage(incoming);
    if (getAppMode() !== from) return false; // another tab switched meanwhile
    const outgoing = layoutStore.getState().layout;
    if (parkHouse(from, outgoing) !== null) {
      notifyRefused(t('careerMode.switchNoRoom'), playCue);
      return false;
    }
    snapshotBeforeReplace(outgoing);
    history.commitNow();
    actions.applyLayout(incoming ?? INITIAL_LAYOUT);
    markLayoutLoaded();
    setAppMode(next);
    selectOnly(null);
    notify(t(next === 'game' ? 'careerMode.switchedToGame' : 'careerMode.switchedToHome'), 'info');
    return true;
  });
}
