import { useEffect, useRef, type RefObject } from 'react';
import { useViewSettings } from '../contexts';
import { planSampleTarget, pickStorey, sampledColour, sceneSampleTarget, type SampleTarget } from '../lib/eyedropper';
import { t } from '../lib/i18n';
import { EDIT_KEYS } from '../lib/keymap';
import { isTypingTarget } from '../lib/walk-input';
import { pickSceneSurface } from '../three/eyedropper-pick';
import { disarmEyedropper, eyedropperOwner, registerEyedropperLayer, setEyedropperBlocked, takeEyedropperColour, useEyedropperOwner } from './eyedropper';
import { useGroundDrawKind } from './ground-draw';
import { usePlanCalibration } from './plan-calibration';
import { hitTest2DItems } from './use-canvas-2d-interaction';
import { useExploring } from './use-exploring';
import { layoutStore } from './use-layout-store';
import { usePhotoModeActive } from './use-photo-mode';
import { useRefusal } from './use-refusal';
import type { ThreeModule } from '../three/builder-utils';
import type * as ThreeNS from 'three';

export interface UseEyedropperLayerOptions {
  canvasRef: RefObject<HTMLCanvasElement>;
  canvas2DRef: RefObject<HTMLCanvasElement>;
  threeModuleRef: { readonly current: ThreeModule | null };
  sceneRef: { readonly current: ThreeNS.Scene | null };
  cameraRef: { readonly current: ThreeNS.Camera | null };
  /** The plan's own client → world mapping, zoom included (`useCanvas2DInteraction`). */
  clientToWorld2D(clientX: number, clientY: number): { x: number; z: number } | null;
  /** The drawer opening or closing puts the pipette down. */
  sidebarCollapsed: boolean;
}

/** A finger's reach on the plan (m): a partition is thin. */
const PLAN_SLOP_TOUCH = 0.12;
const PLAN_SLOP_MOUSE = 0.04;
/** How long after the up a click of the same press may still come. */
const CLICK_WAIT_MS = 300;

/** A press the pipette holds until it is released: a second finger makes it the camera's instead. */
interface HeldPress {
  pointerId: number;
  onPlan: boolean;
  down: PointerEvent;
}

/** The click that follows a press the pipette took is the pipette's too. */
function swallowNextClick(): void {
  const click = (event: MouseEvent): void => {
    event.stopImmediatePropagation();
    window.removeEventListener('click', click, true);
  };
  window.addEventListener('click', click, true);
  window.setTimeout(() => window.removeEventListener('click', click, true), CLICK_WAIT_MS);
}

/** The held first finger, handed on to the canvas after all: the pinch it starts is the camera's. */
function replayDown(held: HeldPress): void {
  const { down } = held;
  const init: PointerEventInit = {
    bubbles: true,
    cancelable: true,
    composed: true,
    pointerId: down.pointerId,
    pointerType: down.pointerType,
    isPrimary: down.isPrimary,
    clientX: down.clientX,
    clientY: down.clientY,
    screenX: down.screenX,
    screenY: down.screenY,
    button: down.button,
    buttons: down.buttons,
    width: down.width,
    height: down.height,
    pressure: down.pressure,
  };
  const event = typeof PointerEvent === 'function' ? new PointerEvent('pointerdown', init) : Object.assign(new MouseEvent('pointerdown', init), { pointerId: down.pointerId, pointerType: down.pointerType });
  down.target?.dispatchEvent(event);
}

/**
 * While the pipette is armed, a press on the 3D canvas or the plan is the
 * pipette's: taken in the window's capture phase, before the drag,
 * selection and camera handlers, and the colour is taken on release. A
 * second finger before then puts the pipette down and hands both fingers to
 * the canvas (a pinch). Escape puts it down, as does a press anywhere else
 * but the pipette, EXPLORE, photo mode, the walkthrough, the drawer, or any
 * drawing tool starting. No pixel is read: the scene is raycast and the
 * plan hit tested, then the colour comes from the house (lib/eyedropper.ts).
 */
export function useEyedropperLayer({ canvasRef, canvas2DRef, threeModuleRef, sceneRef, cameraRef, clientToWorld2D, sidebarCollapsed }: UseEyedropperLayerOptions): void {
  const owner = useEyedropperOwner();
  const refuse = useRefusal();
  const exploring = useExploring();
  const photo = usePhotoModeActive();
  const view = useViewSettings('walkthroughMode', 'drawWallMode', 'drawZoneMode', 'measurementMode');
  const groundKind = useGroundDrawKind();
  const calibrating = usePlanCalibration() !== null;

  useEffect(() => registerEyedropperLayer(), []);

  const blocked = exploring || photo || view.walkthroughMode;
  useEffect(() => setEyedropperBlocked(blocked), [blocked]);
  useEffect(() => () => setEyedropperBlocked(false), []);

  // Anything else taking the presses or the screen puts the pipette down.
  const modeKey = `${sidebarCollapsed}|${view.drawWallMode}|${view.drawZoneMode}|${view.measurementMode}|${groundKind}|${calibrating}`;
  const lastModeKey = useRef(modeKey);
  useEffect(() => {
    if (lastModeKey.current === modeKey) return;
    lastModeKey.current = modeKey;
    disarmEyedropper();
  }, [modeKey]);

  useEffect(() => {
    if (owner === null) return;
    let held: HeldPress | null = null;

    const sample = (event: PointerEvent, onPlan: boolean): string | null => {
      const { layout, activeFloorIndex } = layoutStore.getState();
      const floor = layout.floors[activeFloorIndex];
      if (!floor) return null;
      let target: SampleTarget | null = null;
      let storey = activeFloorIndex;
      if (onPlan) {
        const world = clientToWorld2D(event.clientX, event.clientY);
        if (!world) return null;
        const slop = event.pointerType === 'touch' ? PLAN_SLOP_TOUCH : PLAN_SLOP_MOUSE;
        const item = hitTest2DItems(floor.items, world.x, world.z, slop);
        target = item ? { kind: 'item', itemId: item.id } : planSampleTarget(floor, layout, world, slop);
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
      if (eyedropperOwner() === null) return;
      if (held) {
        // A second finger: the gesture is a pinch or a turn, not a pick.
        const first = held;
        held = null;
        disarmEyedropper();
        if (first.pointerId !== event.pointerId) replayDown(first);
        return;
      }
      const target = event.target;
      const onPlan = target !== null && target === canvas2DRef.current;
      const onScene = target !== null && target === canvasRef.current;
      if (!onPlan && !onScene) {
        // The pipette itself toggles; any other press puts it down and goes on as usual.
        if (!(target instanceof Element && target.closest('[data-eyedropper-button]'))) disarmEyedropper();
        return;
      }
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      held = { pointerId: event.pointerId, onPlan, down: event };
    };
    const onPointerMove = (event: PointerEvent): void => {
      if (held?.pointerId === event.pointerId) event.stopImmediatePropagation();
    };
    const onPointerUp = (event: PointerEvent): void => {
      if (held?.pointerId !== event.pointerId) return;
      event.stopImmediatePropagation();
      const press = held;
      held = null;
      swallowNextClick();
      const colour = sample(press.down, press.onPlan);
      // A miss keeps the pipette in hand for another go.
      if (colour) takeEyedropperColour(colour);
      else refuse(t('catalogueThree.nothingToSample'));
    };
    const onPointerCancel = (event: PointerEvent): void => {
      if (held?.pointerId !== event.pointerId) return;
      event.stopImmediatePropagation();
      held = null;
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== EDIT_KEYS.escape || isTypingTarget(event.target)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat) return;
      held = null;
      disarmEyedropper();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointermove', onPointerMove, true);
    window.addEventListener('pointerup', onPointerUp, true);
    window.addEventListener('pointercancel', onPointerCancel, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointermove', onPointerMove, true);
      window.removeEventListener('pointerup', onPointerUp, true);
      window.removeEventListener('pointercancel', onPointerCancel, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [owner, canvasRef, canvas2DRef, threeModuleRef, sceneRef, cameraRef, clientToWorld2D, refuse]);

  // The editor going away puts the pipette down.
  useEffect(() => () => disarmEyedropper(), []);
}
