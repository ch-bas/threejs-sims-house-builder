import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useRoomEditor, useSelection } from '../contexts';
import { getAppMode, getShowAllTools, subscribeAppMode } from '../lib/career/app-mode';
import { flushPendingSave, getShownMode, noteSwitchedHouse, readModeStamp } from '../lib/career/mode-guard';
import { commitModeSwitch, hasParkedHouse, parkedHouseKey, readParkedHouse, settleParkedHouse, type SwitchRefusal } from '../lib/career/mode-houses';
import { categoryShown, catalogItemShown, toolShown, type ModeTool } from '../lib/career/mode-tools';
import { notify, notifyRefused } from '../lib/editor-notices';
import { t } from '../lib/i18n';
import { withHouseId } from '../lib/ids';
import { INITIAL_LAYOUT } from '../lib/initial-layout';
import { keepHouseAside } from '../lib/persistence';
import { resolvePlanImage } from '../lib/plan-image-ref';
import { openingHouseNow, snapshotBeforeReplace } from '../lib/restore-point';
import { safeGetItem } from '../lib/safe-storage';
import { inSeason } from '../lib/seasons';
import { isTourSession } from '../lib/tour-session';
import { markLayoutLoaded } from './use-achievements';
import { useEvent } from './use-event';
import { notWhileExploring, useExploring } from './use-exploring';
import { useHouseSeason } from './use-house-season';
import { layoutStore, useLayoutStore } from './use-layout-store';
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
  // Seasonal pieces only in their season (#1121).
  const { season } = useHouseSeason(useLayoutStore((state) => state.layout.sunSite));
  return useMemo(
    () => ({
      item: (entry) => catalogItemShown(entry, mode, all) && inSeason(entry.type, season),
      category: (key) => categoryShown(key, mode, all),
    }),
    [mode, all, season]
  );
}

/**
 * Drops the shown mode's parked copy where the main save holds that very
 * house (lib/career/mode-houses): left by a switch a closed tab didn't finish.
 */
export function useSettleParkedHouses(): void {
  const mode = useAppMode();
  useEffect(() => {
    if (mode === null || isTourSession()) return;
    settleParkedHouse(mode);
  }, [mode]);
}

/** Why a switch was refused, in words. */
function refusalText(reason: SwitchRefusal): string {
  switch (reason) {
    case 'otherTab':
    case 'otherMode':
      return t('careerMode.switchOtherTab');
    case 'newer':
      return t('careerMode.switchNewer');
    case 'quota':
    case 'blocked':
    case 'unknown':
      return t('careerMode.switchNoRoom');
  }
}

/** True when another tab switched modes: this tab's house is not the stored mode's. */
export function isModeStale(): boolean {
  const shown = getShownMode();
  if (shown === null) return false;
  const stamp = readModeStamp();
  return (stamp !== null && stamp !== shown) || (getAppMode() ?? 'home') !== shown;
}

/**
 * Switch Game ⇄ Home builder (#1036): the house on screen is kept as the
 * outgoing mode's house and the other mode's house (or an empty lot, the
 * first time) becomes the save, all written before the screen changes
 * (`commitModeSwitch`); then it opens as a whole-house load, and the history
 * starts there, so undo never brings the other mode's house back. Resolves
 * whether it switched; a refusal says why and changes nothing.
 */
export function useSwitchAppMode(): (next: AppMode) => Promise<boolean> {
  const { actions, history, playCue } = useRoomEditor();
  const { selectOnly } = useSelection();
  const exploring = useExploring();
  return useEvent(async (next: AppMode) => {
    // A tour is someone else's house, shown read-only: no switch (the menu isn't shown there).
    if (isTourSession()) return false;
    // EXPLORE never changes the house (#643).
    if (exploring) {
      notifyRefused(notWhileExploring(), playCue);
      return false;
    }
    if (isModeStale()) {
      notifyRefused(t('careerMode.switchOtherTab'), playCue);
      return false;
    }
    const from = getShownMode() ?? getAppMode() ?? 'home';
    if (from === next) return true;
    if (openingHouseNow() !== null) {
      notifyRefused(t('careerMode.switchWhileOpening'), playCue);
      return false;
    }
    let incoming = readParkedHouse(next);
    if (incoming === null && hasParkedHouse(next)) {
      // Unreadable: kept as a recovered copy before the slot is reused.
      const raw = safeGetItem(parkedHouseKey(next));
      const kept = raw === null ? 'nothing' : keepHouseAside(raw);
      if (kept !== 'kept' && kept !== 'nothing') {
        notifyRefused(t('careerMode.switchNoRoom'), playCue);
        return false;
      }
      notify(t('careerMode.otherHouseKeptAside'), 'info');
    }
    // Its floor-plan image first (#936).
    if (incoming !== null) incoming = await resolvePlanImage(incoming);
    if (isModeStale() || openingHouseNow() !== null) {
      notifyRefused(t('careerMode.switchOtherTab'), playCue);
      return false;
    }
    // An edit still in the debounce window is saved first, so the house parked is the one saved.
    const flushed = flushPendingSave();
    if (flushed !== 'saved') {
      notifyRefused(refusalText(flushed === 'newer' ? 'newer' : 'quota'), playCue);
      return false;
    }
    const outgoing = layoutStore.getState().layout;
    const opening = withHouseId(incoming ?? INITIAL_LAYOUT);
    const outcome = commitModeSwitch(from, next, outgoing, opening);
    if (!outcome.ok) {
      notifyRefused(refusalText(outcome.reason), playCue);
      return false;
    }
    snapshotBeforeReplace(outgoing);
    history.commitNow();
    actions.applyLayout(opening);
    // The house a crash flush may write is the incoming one from here on.
    noteSwitchedHouse(layoutStore.getState().layout);
    markLayoutLoaded();
    // A mode is a history boundary: undo must not bring the other mode's house back.
    history.clear(layoutStore.getState().layout);
    selectOnly(null);
    notify(t(next === 'game' ? 'careerMode.switchedToGame' : 'careerMode.switchedToHome'), 'info');
    return true;
  });
}
