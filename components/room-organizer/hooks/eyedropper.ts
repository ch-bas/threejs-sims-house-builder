import { useEffect, useSyncExternalStore, type RefObject } from 'react';
import { announce } from '../lib/announce';
import { planSampleTarget, pickStorey, sampledColour, sceneSampleTarget, type SampleTarget } from '../lib/eyedropper';
import { t } from '../lib/i18n';
import { EDIT_KEYS } from '../lib/keymap';
import { pickSceneSurface } from '../three/eyedropper-pick';
import { hitTest2DItems } from './use-canvas-2d-interaction';
import { layoutStore } from './use-layout-store';
import { useRefusal } from './use-refusal';
import type { ThreeModule } from '../three/builder-utils';
import type * as ThreeNS from 'three';

/**
 * The colour eyedropper (#1116): the pipette in a colour picker arms it, and
 * the next press on the house, in 3D or on the plan, takes that surface's
 * colour. View state only, one editor at a time like the garden tool
 * (`ground-draw.ts`): the arming picker owns it and lets go when it unmounts.
 */
type Taker = (colour: string) => void;

let armed: { token: number; take: Taker } | null = null;
let nextToken = 1;
const listeners = new Set<() => void>();

function emit(): void {
  if (typeof document !== 'undefined') {
    if (armed) document.documentElement.dataset.eyedropper = '';
    else delete document.documentElement.dataset.eyedropper;
  }
  for (const listener of listeners) listener();
}

/** Arm the pipette: `take` gets the colour of the next surface pressed. Returns the owner's token. */
export function armEyedropper(take: Taker): number {
  const token = nextToken++;
  armed = { token, take };
  emit();
  announce(t('catalogueThree.pickingColour'), { tag: 'eyedropper' });
  return token;
}

/** Put the pipette down; with a token, only if that owner still holds it. */
export function disarmEyedropper(token?: number): void {
  if (!armed || (token !== undefined && armed.token !== token)) return;
  armed = null;
  emit();
}

/** The token of the pipette's owner, or null. */
export function eyedropperOwner(): number | null {
  return armed?.token ?? null;
}

function takeColour(colour: string): void {
  const take = armed?.take;
  armed = null;
  emit();
  take?.(colour);
  announce(t('catalogueThree.colourTaken', { colour }), { tag: 'eyedropper' });
}

/** How long after the up a click of the same press may still come. */
const CLICK_WAIT_MS = 300;

/**
 * The rest of a press the pipette took (its up and its click) is the
 * pipette's too, even once it is put down: the canvas never saw it start.
 */
function swallowRestOfPress(pointerId: number): void {
  const end = (event: PointerEvent): void => {
    if (event.pointerId !== pointerId) return;
    event.stopImmediatePropagation();
    if (event.type === 'pointermove') return;
    window.removeEventListener('pointermove', end, true);
    window.removeEventListener('pointerup', end, true);
    window.removeEventListener('pointercancel', end, true);
    // The click follows the up; nothing waits long for a click that never comes.
    window.setTimeout(() => window.removeEventListener('click', click, true), CLICK_WAIT_MS);
  };
  const click = (event: MouseEvent): void => {
    event.stopImmediatePropagation();
    window.removeEventListener('click', click, true);
  };
  window.addEventListener('pointermove', end, true);
  window.addEventListener('pointerup', end, true);
  window.addEventListener('pointercancel', end, true);
  window.addEventListener('click', click, true);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The token of whoever holds the pipette, re-rendering when it changes. */
export function useEyedropperOwner(): number | null {
  return useSyncExternalStore(subscribe, eyedropperOwner, () => null);
}

export interface UseEyedropperLayerOptions {
  canvasRef: RefObject<HTMLCanvasElement>;
  canvas2DRef: RefObject<HTMLCanvasElement>;
  threeModuleRef: { readonly current: ThreeModule | null };
  sceneRef: { readonly current: ThreeNS.Scene | null };
  cameraRef: { readonly current: ThreeNS.Camera | null };
  clientToWorld2D(clientX: number, clientY: number): { x: number; z: number } | null;
}

/** A finger's reach on the plan (m): a partition is thin. */
const PLAN_SLOP_TOUCH = 0.12;
const PLAN_SLOP_MOUSE = 0.04;

/**
 * While the pipette is armed, a press on the 3D canvas or the plan is the
 * pipette's alone: taken in the window's capture phase, before the drag,
 * selection and camera handlers, and the rest of that press (up, click) with
 * it. Escape puts the pipette down; so does a press anywhere else but the
 * pipette itself. No pixel is read: the scene is raycast and the plan hit
 * tested, then the colour comes from the house (lib/eyedropper.ts).
 */
export function useEyedropperLayer({ canvasRef, canvas2DRef, threeModuleRef, sceneRef, cameraRef, clientToWorld2D }: UseEyedropperLayerOptions): void {
  const owner = useEyedropperOwner();
  const refuse = useRefusal();
  useEffect(() => {
    if (owner === null) return;

    const sample = (event: PointerEvent, onPlan: boolean): string | null => {
      const { layout, activeFloorIndex } = layoutStore.getState();
      const floor = layout.floors[activeFloorIndex];
      if (!floor) return null;
      let target: SampleTarget | null = null;
      let storey = activeFloorIndex;
      if (onPlan) {
        const world = clientToWorld2D(event.clientX, event.clientY);
        if (!world) return null;
        const touch = event.pointerType === 'touch';
        const item = hitTest2DItems(floor.items, world.x, world.z, touch ? PLAN_SLOP_TOUCH : PLAN_SLOP_MOUSE);
        target = item ? { kind: 'item', itemId: item.id } : planSampleTarget(floor, layout, world, touch ? PLAN_SLOP_TOUCH : PLAN_SLOP_MOUSE);
      } else {
        const canvas = canvasRef.current;
        const THREE = threeModuleRef.current;
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        if (!canvas || !THREE || !scene || !camera) return null;
        const rect = canvas.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return null;
        const ndc = { x: ((event.clientX - rect.left) / rect.width) * 2 - 1, y: -((event.clientY - rect.top) / rect.height) * 2 + 1 };
        const pick = pickSceneSurface(THREE, scene, camera, ndc);
        if (pick) {
          storey = pickStorey(pick, activeFloorIndex);
          target = sceneSampleTarget(pick, layout.floors[storey], layout);
        }
      }
      return target ? sampledColour(layout, storey, target) : null;
    };

    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target;
      const onPlan = target !== null && target === canvas2DRef.current;
      const onScene = target !== null && target === canvasRef.current;
      if (!onPlan && !onScene) {
        // The pipette itself toggles; any other press puts it down and goes on as usual.
        if (!(target instanceof Element && target.closest('[data-eyedropper-button]'))) disarmEyedropper();
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      swallowRestOfPress(event.pointerId);
      if (event.button !== 0) return;
      const colour = sample(event, onPlan);
      // A miss keeps the pipette in hand for another go.
      if (colour) takeColour(colour);
      else refuse(t('catalogueThree.nothingToSample'));
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== EDIT_KEYS.escape) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat) return;
      disarmEyedropper();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [owner, canvasRef, canvas2DRef, threeModuleRef, sceneRef, cameraRef, clientToWorld2D, refuse]);

  // The editor going away puts the pipette down.
  useEffect(() => () => disarmEyedropper(), []);
}
