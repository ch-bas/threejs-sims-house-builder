import { SHARP_CHECK_SECONDS, type SharpMode } from '../lib/sharp-people';
import { createSharpPeople } from '../three/sharp-people';
import { setSharpProbe, sharpCapture } from './sharp-capture';
import type { UseThreeSceneResult } from './use-three-scene';

export type SharpPeopleScene = Pick<UseThreeSceneResult, 'invalidate' | 'addDecorativeStep' | 'threeModuleRef' | 'sceneRef' | 'cameraRef' | 'rendererRef'>;

/**
 * The sharp people at work (#1208), loaded with the swap code in its own
 * chunk by hooks/use-sharp-people: looks the people over four times a
 * second on the frame budget, answers the captures' probe
 * (hooks/sharp-capture), and on stop softens everyone and frees every sharp
 * body.
 */
export function runSharpPeople(
  THREE: typeof import('../three/three-runtime'),
  { invalidate, addDecorativeStep, sceneRef, cameraRef, rendererRef }: SharpPeopleScene,
  modeRef: { readonly current: SharpMode }
): () => void {
  const sharp = createSharpPeople({ THREE, prepare: (texture) => rendererRef.current?.initTexture(texture) });
  let clock = 0;
  let sinceCheck = SHARP_CHECK_SECONDS;
  const check = (): boolean => {
    sinceCheck = 0;
    const sceneNow = sceneRef.current;
    const cameraNow = cameraRef.current;
    if (!sceneNow || !cameraNow) return false;
    const capture = sharpCapture();
    return sharp.step(sceneNow, cameraNow, modeRef.current, clock, {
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
  return () => {
    removeStep();
    removeProbe();
    if (sharp.release()) invalidate();
  };
}
