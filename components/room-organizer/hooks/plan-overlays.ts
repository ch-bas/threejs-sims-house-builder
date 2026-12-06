import { requestFloorPlanRepaint } from '../canvas-2d/render';
import { lazyPart } from './lazy-part';

/*
 * The editor's own overlays' code (`plan-overlays-chunk.ts`): the sun hours,
 * the electrical layer, the plan checks and the delivery route. A chunk of
 * its own, so it stays out of the editor's first download; it loads the
 * first time the editor's plan paints or the sun hours show in 3D (or when
 * the page is idle after the first frame), and the plans repaint with the
 * overlays once it is there. A failed load draws none of them, and a later
 * paint tries again.
 */

export type PlanOverlays = typeof import('./plan-overlays-chunk');

export const planOverlaysPart = lazyPart((): Promise<PlanOverlays> => import('./plan-overlays-chunk'));

let repaintAsked = false;

/** The overlays' code for a plan paint; while it isn't there, asks for it and repaints the plans when it lands. */
export function planOverlays(): PlanOverlays | null {
  const loaded = planOverlaysPart.loaded();
  if (loaded === null && !repaintAsked) {
    repaintAsked = true;
    void planOverlaysPart.preload().then((module) => {
      repaintAsked = false;
      if (module !== null) requestFloorPlanRepaint();
    });
  }
  return loaded;
}
