import { useEffect, useSyncExternalStore, type RefObject } from 'react';
import { setPlanZoom } from '../canvas-2d/plan-zoom';
import { repaintFloorPlans } from '../canvas-2d/render';
import type { AccessReporter } from '../lib/access-check';
import type { AccessRuleSetId } from '../lib/access-rules';
import type { FurnitureItem, Vec2 } from '../lib/types';

/**
 * The plan checks' view state (#1107, #1108): whether the access check's
 * marks show on the plan, under which rule set, and the line last tapped.
 * View state, never part of the house: nothing is saved, undone or shared.
 * The plan reads it at each paint; a change repaints every plan.
 */
export interface PlanChecksState {
  /** The access check shows on the plan. */
  access: boolean;
  ruleSet: AccessRuleSetId;
  /** The finding last tapped, drawn stronger; null for none. */
  focus: string | null;
  /** The check itself, once its module has loaded: it loads the first time the check is switched on. */
  report: AccessReporter | null;
}

let state: PlanChecksState = { access: false, ruleSet: 'simple', focus: null, report: null };
const listeners = new Set<() => void>();

export function getPlanChecks(): PlanChecksState {
  return state;
}

function update(patch: Partial<PlanChecksState>): void {
  const next = { ...state, ...patch };
  if (next.access === state.access && next.ruleSet === state.ruleSet && next.focus === state.focus && next.report === state.report) return;
  state = next;
  for (const listener of listeners) listener();
  repaintFloorPlans();
}

let loading: Promise<void> | null = null;

/** Load the access check's module once; the plans repaint with its marks when it lands. */
function loadAccessCheck(): void {
  loading ??= import('../lib/access-check')
    .then((module) => update({ report: module.accessReport }))
    .catch(() => {
      // A failed chunk load: try again on the next switch-on.
      loading = null;
    });
}

export function setAccessCheck(access: boolean): void {
  if (access) loadAccessCheck();
  update(access ? { access } : { access, focus: null });
}

export function setAccessRuleSet(ruleSet: AccessRuleSetId): void {
  update({ ruleSet, focus: null });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const SERVER_STATE = state;

export function usePlanChecks(): PlanChecksState {
  return useSyncExternalStore(subscribe, getPlanChecks, () => SERVER_STATE);
}

/** Where to frame: a point on the active storey and how much round it to show (m). */
export interface CheckFrame {
  at: Vec2;
  size: number;
}

const frameListeners = new Set<(frame: CheckFrame) => void>();

/** Mark a finding and frame it: the 3D camera or the plan's zoom, whichever shows. */
export function frameCheck(focus: string | null, frame: CheckFrame): void {
  update({ focus });
  for (const listener of frameListeners) listener(frame);
}

/** How far the plan zooms in on a framed finding at most. */
const MAX_FRAME_ZOOM = 4;

export interface PlanCheckFramingOptions {
  focusOnItem: (item: FurnitureItem | null) => void;
  canvas2DRef: RefObject<HTMLCanvasElement | null>;
  view2D: boolean;
  /** The house's footprint rectangle: the plan's zoom is held from its north-west corner. */
  width: number;
  depth: number;
}

/**
 * Frames what the checks' panel taps (#1107, #1108): in 3D the orbit camera
 * looks at it, as F does at an item; on the plan the view zooms in on it.
 */
export function usePlanCheckFraming({ focusOnItem, canvas2DRef, view2D, width, depth }: PlanCheckFramingOptions): void {
  useEffect(() => {
    const listener = ({ at, size }: CheckFrame): void => {
      const canvas = canvas2DRef.current;
      if (view2D && canvas) {
        const zoom = Math.min(MAX_FRAME_ZOOM, Math.max(1.5, Math.max(width, depth) / Math.max(1, size * 3)));
        setPlanZoom(canvas, { zoom, u: at.x + width / 2, v: at.z + depth / 2 });
        return;
      }
      focusOnItem({ id: 'plan-check', type: 'plan-check', name: '', width: size, depth: size, height: 1, color: '#000000', icon: '', position: at });
    };
    frameListeners.add(listener);
    return () => {
      frameListeners.delete(listener);
    };
  }, [focusOnItem, canvas2DRef, view2D, width, depth]);
}
