import { useEffect, useMemo, useRef } from 'react';
import { SHARP_CHECK_SECONDS, type SharpMode, sharpMode } from '../lib/sharp-people';
import { drawsForPhone } from '../three/texture-settings';
import { setSharpProbe, sharpCapture } from './sharp-capture';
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
  const { invalidate, addDecorativeStep, threeModuleRef, sceneRef, cameraRef, rendererRef } = scene;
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
    let end = () => {};
    void import('../three/sharp-people')
      .then(({ createSharpPeople }) => {
        if (ended) return;
        const sharp = createSharpPeople({
          THREE,
          prepare: (texture) => rendererRef.current?.initTexture(texture),
        });
        let clock = 0;
        let sinceCheck = SHARP_CHECK_SECONDS;
        const check = (): boolean => {
          sinceCheck = 0;
          const sceneNow = sceneRef.current;
          const camera = cameraRef.current;
          if (!sceneNow || !camera) return false;
          const capture = sharpCapture();
          return sharp.step(sceneNow, camera, modeRef.current, clock, {
            frozen: capture?.kind === 'clip',
            anyDirection: capture?.kind === 'panorama',
            ...(capture?.kind === 'panorama' ? { from: capture.eye } : {}),
          });
        };
        const removeStep = addDecorativeStep((delta) => {
          clock += delta;
          sinceCheck += delta;
          if (sinceCheck < SHARP_CHECK_SECONDS) return false;
          return check();
        });
        // A capture asks: look now (a swap repaints), and say whether anything is still loading.
        const removeProbe = setSharpProbe(() => {
          if (check()) invalidate();
          return sharp.waiting();
        });
        end = () => {
          removeStep();
          removeProbe();
          if (sharp.release()) invalidate();
        };
      })
      .catch((error: unknown) => {
        console.warn('Sharper people are unavailable; the light ones stay.', error);
      });
    return () => {
      ended = true;
      end();
    };
  }, [on, threeModuleRef, rendererRef, sceneRef, cameraRef, addDecorativeStep, invalidate]);

  return mode;
}
