import { useEffect, useSyncExternalStore, type RefObject } from 'react';
import { setPlanZoom } from '../canvas-2d/plan-zoom';
import { repaintFloorPlans } from '../canvas-2d/render';
import { loadOptionalChunk } from './lazy-part';
import { isLoadedLayout } from './use-achievements';
import { layoutStore } from './use-layout-store';
import type { AccessReporter } from '../lib/access-check';
import type { AccessRuleSetId } from '../lib/access-rules';
import type { FurnitureItem, Vec2 } from '../lib/types';

/**
 * The plan checks' view state (#1107, #1108): whether the access check's
 * marks show on the plan, under which rule set, whether the kitchen
 * triangle shows, and the line last tapped. View state, never part of the
 * house: nothing is saved, undone or shared. The plan reads it at each
 * paint; a change repaints every plan.
 */
export interface PlanChecksState {
  /** The access check shows on the plan. */
  access: boolean;
  ruleSet: AccessRuleSetId;
  /** The kitchen work triangle shows on the plan (on unless switched off). */
  triangle: boolean;
  /** The finding last tapped, drawn stronger; null for none. Cleared on a storey change and a whole-house load. */
  focus: string | null;
  /** The check itself, once its module has loaded: it loads the first time the check is switched on. */
  report: AccessReporter | null;
  /** Its module is on its way. */
  loading: boolean;
}

let state: PlanChecksState = { access: false, ruleSet: 'simple', triangle: true, focus: null, report: null, loading: false };
const listeners = new Set<() => void>();

export function getPlanChecks(): PlanChecksState {
  return state;
}

function update(patch: Partial<PlanChecksState>): void {
  const next = { ...state, ...patch };
  if ((Object.keys(next) as (keyof PlanChecksState)[]).every((key) => next[key] === state[key])) return;
  state = next;
  watchFocus();
  for (const listener of listeners) listener();
  repaintFloorPlans();
}

/**
 * While a finding is marked, watch the editor: another storey, another
 * house, or the same house loaded again ends the mark. The ids of findings
 * follow rooms, so an edit on the same storey keeps it.
 */
let stopWatching: (() => void) | null = null;
function watchFocus(): void {
  if (state.focus === null) {
    stopWatching?.();
    stopWatching = null;
    return;
  }
  if (stopWatching) return;
  const start = layoutStore.getState();
  const floorId = (s: typeof start): string | undefined => s.layout.floors[s.activeFloorIndex]?.id;
  stopWatching = layoutStore.subscribe((now) => {
    if (now.activeFloorIndex !== start.activeFloorIndex || now.layout.id !== start.layout.id || floorId(now) !== floorId(start)) {
      update({ focus: null });
      return;
    }
    // A whole-house load marks its layout right after applying it.
    queueMicrotask(() => {
      if (state.focus !== null && isLoadedLayout(layoutStore.getState().layout)) update({ focus: null });
    });
  });
}

let loading: Promise<void> | null = null;

/** Load the access check's module once; the plans repaint with its marks when it lands. */
function loadAccessCheck(onFailed: () => void): void {
  if (state.report) return;
  update({ loading: true });
  loading ??= loadOptionalChunk(() => import('../lib/access-check'))
    .then((module) => update({ report: module.accessReport, loading: false }))
    .catch(() => {
      // A failed chunk load (offline, a new build): say so, and try again on the next switch-on.
      loading = null;
      update({ access: false, loading: false });
      onFailed();
    });
}

/** Switch the access check on or off; `onLoadFailed` says why when its module can't load. */
export function setAccessCheck(access: boolean, onLoadFailed: () => void = () => {}): void {
  update(access ? { access } : { access, focus: null });
  if (access) loadAccessCheck(onLoadFailed);
}

export function setAccessRuleSet(ruleSet: AccessRuleSetId): void {
  update({ ruleSet, focus: null });
}

export function setKitchenTriangle(triangle: boolean): void {
  update({ triangle });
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
