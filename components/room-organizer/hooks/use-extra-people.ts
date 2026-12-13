import { useCallback, useEffect, useSyncExternalStore, type MutableRefObject } from 'react';
import { type ExtraPeopleFile, extraPeopleFailed, extraPeopleReady, loadExtraPeople, subscribeExtraPeople } from '../three/extra-people';

type ThreeModule = typeof import('../three/three-runtime');

/**
 * Fetches a people file shown only on demand (three/extra-people: the work
 * clothes #1207, the children #1197) once `needed` and the first people
 * file is in (`firstFileIn`), and says where it is: `ready` (its bodies
 * are in), `failed` (the last try failed; a later need tries again after
 * the back-off) or `pending`, re-rendering when it settles. A house that
 * never needs one never fetches it.
 */
export type ExtraPeopleState = 'pending' | 'ready' | 'failed';

export function useExtraPeople(threeModuleRef: MutableRefObject<ThreeModule | null>, file: ExtraPeopleFile, needed: boolean, firstFileIn: boolean): ExtraPeopleState {
  const read = useCallback((): ExtraPeopleState => (extraPeopleReady(file) ? 'ready' : extraPeopleFailed(file) ? 'failed' : 'pending'), [file]);
  const state = useSyncExternalStore(subscribeExtraPeople, read, () => 'pending' as const);
  const ready = state === 'ready';
  useEffect(() => {
    if (!needed || !firstFileIn || ready) return;
    const THREE = threeModuleRef.current;
    if (THREE) void loadExtraPeople(THREE, file);
  }, [file, needed, firstFileIn, ready, threeModuleRef]);
  return state;
}
