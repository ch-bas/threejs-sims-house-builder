import { useEffect, useMemo, useRef } from 'react';
import { type SharpMode, sharpMode } from '../lib/sharp-mode';
import { drawsForPhone } from '../three/texture-settings';
import { currentQuality } from './use-three-scene';
import type { UseThreeSceneResult } from './use-three-scene';
import type { QualityChoice } from '../lib/render-quality';

export interface UseSharpPeopleOptions {
  /** The scene is up and a person can be drawn (the first people file is in). */
  ready: boolean;
  photo: boolean;
  exploring: boolean;
  view2D: boolean;
  renderQuality: QualityChoice | undefined;
  scene: Pick<UseThreeSceneResult, 'invalidate' | 'addDecorativeStep' | 'threeModuleRef' | 'sceneRef' | 'cameraRef' | 'rendererRef'>;
}

/**
 * Sharper people in photo mode and face to face in EXPLORE (#1208): while
 * either lasts, the people in view swap to their sharp bodies
 * (three/sharp-people), looked over four times a second on the frame
 * budget; when it ends, all of them go back and the sharp bodies are freed.
 * Never on phones or the Low tier (lib/sharp-people `sharpMode`). The swap
 * code is its own chunk, fetched the first time it's needed: the first
 * load doesn't grow.
 */
export function useSharpPeople({ ready, photo, exploring, view2D, renderQuality, scene }: UseSharpPeopleOptions): SharpMode {
  const { threeModuleRef } = scene;
  const phone = useMemo(() => drawsForPhone(), []);
  const tier = useMemo(() => currentQuality(renderQuality).tier, [renderQuality]);
  const mode = ready ? sharpMode({ photo, exploring, phone, tier, view2D }) : null;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const on = mode !== null;

  useEffect(() => {
    const THREE = threeModuleRef.current;
    if (!on || !THREE) return undefined;
    let ended = false;
    let stop = () => {};
    // The swap code and its runner are their own chunk: the first load doesn't grow.
    import('./sharp-people-runner').then(
      ({ runSharpPeople }) => {
        if (!ended) stop = runSharpPeople(THREE, scene, modeRef);
      },
      (error: unknown) => console.warn('No sharp people', error)
    );
    return () => {
      ended = true;
      stop();
    };
    // The scene's refs and callbacks are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);

  return mode;
}
