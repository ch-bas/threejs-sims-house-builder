import { useCallback, useEffect, useSyncExternalStore, type MutableRefObject } from 'react';
import { type ExtraPeopleFile, extraPeopleReady, loadExtraPeople, subscribeExtraPeople } from '../three/extra-people';

type ThreeModule = typeof import('../three/three-runtime');

/**
 * Fetches a people file shown only on demand (three/extra-people: the work
 * clothes #1207, the children #1197) once `needed` and the first people
 * file is in (`firstFileIn`), and says whether its bodies are in
 * (re-rendering when it settles). A house that never needs one never
 * fetches it.
 */
export function useExtraPeople(threeModuleRef: MutableRefObject<ThreeModule | null>, file: ExtraPeopleFile, needed: boolean, firstFileIn: boolean): boolean {
  const read = useCallback(() => extraPeopleReady(file), [file]);
  const ready = useSyncExternalStore(subscribeExtraPeople, read, () => false);
  useEffect(() => {
    if (!needed || !firstFileIn || ready) return;
    const THREE = threeModuleRef.current;
    if (THREE) void loadExtraPeople(THREE, file);
  }, [file, needed, firstFileIn, ready, threeModuleRef]);
  return ready;
}
