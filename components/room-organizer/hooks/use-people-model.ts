import { useEffect, useState } from 'react';
import { type PeopleStage, loadMorePeople, loadPeopleModel, peopleModelStage } from '../three/people-model';

type ThreeModule = typeof import('../three/three-runtime');

/**
 * Fetches the people the first time they're needed — a person placed in the
 * layout, or the walkers switched on — so layouts without people never pay
 * for the download: people-rb.glb first (two bodies and the clips), then
 * people-rb-more.glb (six more bodies). Returns how far that has got
 * (`peopleModelStage`): 1 once the first file is in, 2 once there is no
 * more to load. The scene effects rebuild placed people at each step; the
 * walkers are dressed at 2.
 */
export function usePeopleModel(
  threeModuleRef: React.MutableRefObject<ThreeModule | null>,
  isReady: boolean,
  needed: boolean
): PeopleStage {
  const [stage, setStage] = useState<PeopleStage>(() => peopleModelStage());

  useEffect(() => {
    if (stage === 2 || !isReady || !needed) return undefined;
    const THREE = threeModuleRef.current;
    if (!THREE) return undefined;
    let cancelled = false;
    void (async () => {
      const model = await loadPeopleModel(THREE);
      if (cancelled || !model) return;
      setStage(peopleModelStage());
      await loadMorePeople(THREE);
      if (!cancelled) setStage(peopleModelStage());
    })();
    return () => {
      cancelled = true;
    };
  }, [stage, isReady, needed, threeModuleRef]);

  return stage;
}
