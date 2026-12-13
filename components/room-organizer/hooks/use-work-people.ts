import { useEffect, useSyncExternalStore, type MutableRefObject } from 'react';
import { loadWorkPeople, subscribeWorkPeople, workPeopleReady } from '../three/work-people';

type ThreeModule = typeof import('../three/three-runtime');

/**
 * #1207: fetches the people in work clothes (people-rb-work.glb) once
 * `needed` and the first people file is in (`firstFileIn`), and says
 * whether they are in (re-rendering when they settle). A house that never
 * needs one never fetches it.
 */
export function useWorkPeople(threeModuleRef: MutableRefObject<ThreeModule | null>, needed: boolean, firstFileIn: boolean): boolean {
  const ready = useSyncExternalStore(subscribeWorkPeople, workPeopleReady, () => false);
  useEffect(() => {
    if (!needed || !firstFileIn || ready) return;
    const THREE = threeModuleRef.current;
    if (THREE) void loadWorkPeople(THREE);
  }, [needed, firstFileIn, ready, threeModuleRef]);
  return ready;
}
