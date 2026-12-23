import { useEffect, useRef } from 'react';
import { holdTabLock, indexedDbSweepableStore, indexedDbText, isOnlyTab, sweepBlobs } from '../lib/blob-sweep';
import { compactPlanImage } from '../lib/plan-image-ref';
import { isTourSession } from '../lib/tour-session';
import type { RoomLayout } from '../lib/types';

/** Long after the start: the saved house, its images and its models are read by then. */
const AFTER_START_MS = 30_000;

async function sweepPage(layout: RoomLayout): Promise<void> {
  // A tour touches none of the visitor's storage.
  if (typeof indexedDB === 'undefined' || isTourSession()) return;
  const [{ PLAN_IMAGE_RECORDS }, { MODEL_RECORDS }, { RECOVERY_PAYLOADS }] = await Promise.all([
    import('../lib/plan-image-store'),
    import('../lib/model-store'),
    import('../lib/replace-recovery'),
  ]);
  await sweepBlobs({
    storage: window.localStorage,
    stores: [PLAN_IMAGE_RECORDS, MODEL_RECORDS].map((where) => indexedDbSweepableStore(indexedDB, where)),
    otherText: async () => JSON.stringify(compactPlanImage(layout, true)) + (await indexedDbText(indexedDB, RECOVERY_PAYLOADS)),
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
    holdTabLock(navigator.locks);
    const timer = window.setTimeout(() => void sweepPage(layoutRef.current).catch(() => undefined), AFTER_START_MS);
    return () => window.clearTimeout(timer);
  }, []);
}
