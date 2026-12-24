import { useEffect, useRef } from 'react';
import { holdTabLock, indexedDbSweepableStore, indexedDbText, isOnlyTab, sweepBlobs } from '../lib/blob-sweep';
import { itemsOnClipboard, roomOnClipboard } from '../lib/clipboard';
import { undoNoticesRaised } from '../lib/editor-notices';
import { compactPlanImage } from '../lib/plan-image-ref';
import { isTourSession } from '../lib/tour-session';
import { heldHistorySnapshots } from './use-history';
import { layoutStore } from './use-layout-store';
import type { RoomLayout } from '../lib/types';

/** Long after the start: the saved house, its images and its models are read by then. */
const AFTER_START_MS = 30_000;

/**
 * What this tab's memory names, read when it is called: the house on screen
 * (as rendered and as the store has it), every undo and redo step and the
 * clipboard. Null once an Undo notice was raised in this page load: what it
 * would put back is out of reach, so this load deletes nothing.
 */
function heldInMemory(onScreen: () => RoomLayout, texts: WeakMap<object, string>): string | null {
  if (undoNoticesRaised() > 0) return null;
  const houseText = (house: unknown): string => {
    if (typeof house !== 'object' || house === null) return JSON.stringify(house) ?? '';
    let text = texts.get(house);
    if (text === undefined) {
      // A plan image this tab knows to be stored counts by its ref.
      text = JSON.stringify(compactPlanImage(house as RoomLayout, true));
      texts.set(house, text);
    }
    return text;
  };
  const houses = new Set<unknown>([onScreen(), layoutStore.getState().layout, ...heldHistorySnapshots()]);
  return [...houses].map(houseText).join('') + JSON.stringify([itemsOnClipboard(), roomOnClipboard()]);
}

async function sweepPage(onScreen: () => RoomLayout): Promise<void> {
  // A tour touches none of the visitor's storage.
  if (typeof indexedDB === 'undefined' || isTourSession()) return;
  const [{ PLAN_IMAGE_RECORDS }, { MODEL_RECORDS }, { RECOVERY_PAYLOADS }] = await Promise.all([
    import('../lib/plan-image-store'),
    import('../lib/model-store'),
    import('../lib/replace-recovery'),
  ]);
  // Houses don't change in place: each is turned into text once per sweep.
  const texts = new WeakMap<object, string>();
  const heldText = (): string | null => heldInMemory(onScreen, texts);
  await sweepBlobs({
    storage: window.localStorage,
    stores: [PLAN_IMAGE_RECORDS, MODEL_RECORDS].map((where) => indexedDbSweepableStore(indexedDB, where)),
    otherText: async () => (heldText() ?? '') + (await indexedDbText(indexedDB, RECOVERY_PAYLOADS)),
    heldText,
    onlyTab: () => isOnlyTab(navigator.locks),
    now: Date.now(),
  });
}

/**
 * Cleans up the stored images and models nothing names any more (#1269),
 * once per page load, well after the start. Whatever goes wrong, the records
 * stay and the next load tries again.
 */
export function useBlobSweep(layout: RoomLayout): void {
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  useEffect(() => {
    // Once per page: an effect that runs again (strict mode) must not count as a second tab.
    holdTabLock(navigator.locks);
    const timer = window.setTimeout(() => void sweepPage(() => layoutRef.current).catch(() => undefined), AFTER_START_MS);
    return () => window.clearTimeout(timer);
  }, []);
}
