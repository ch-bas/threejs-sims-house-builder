'use client';

import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { notify } from '../lib/editor-notices';
import { modelRefsOf } from '../lib/model-ref';
import {
  importedModelState,
  importedModelsVersion,
  keepImportedModels,
  resetImportedModels,
  retryMissingModels,
  subscribeImportedModels,
} from '../three/imported-models';
import { useT } from './use-t';
import type { RoomLayout } from '../lib/types';

/**
 * Imported models in the scene (#1179): the ones the house names stay
 * parsed, one it no longer names is freed, all of them at unmount. A model
 * that can't be had here (a share link, another device, a cleared store) is
 * said once, with how many the house names that show as boxes; missing ones
 * are tried again when the tab is shown and on the next pin after a while.
 */
export function useImportedModels(floors: RoomLayout['floors']): void {
  const t = useT();
  const refsKey = useMemo(() => modelRefsOf({ floors }).join(' '), [floors]);
  useEffect(() => {
    keepImportedModels(refsKey === '' ? [] : refsKey.split(' '));
  }, [refsKey]);
  useEffect(() => () => resetImportedModels(), []);
  // Shown again: another tab may have stored a missing model, or IndexedDB has woken up.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') retryMissingModels(true);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);
  const tick = useSyncExternalStore(subscribeImportedModels, importedModelsVersion, importedModelsVersion);
  const told = useRef(new Set<string>());
  useEffect(() => {
    if (refsKey === '') return;
    const missing = refsKey.split(' ').filter((ref) => importedModelState(ref) === 'missing');
    const fresh = missing.filter((ref) => !told.current.has(ref));
    if (fresh.length === 0) return;
    for (const ref of fresh) told.current.add(ref);
    notify(t('modelImport.missing', { count: missing.length }), 'info');
  }, [refsKey, tick, t]);
}
