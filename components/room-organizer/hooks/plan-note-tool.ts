import { useSyncExternalStore } from 'react';
import { setPlanNotesPaint } from '../canvas-2d/plan-notes';
import { repaintFloorPlans } from '../canvas-2d/render';
import { setPlanNotesHidden } from '../lib/plan-notes';
import type { Vec2 } from '../lib/types';

/**
 * The plan-note tool (#1181): view state, never part of the house. Whether
 * a tap on the plan adds a note (`armed`), whether the notes show at all
 * (`hidden`, the Show notes switch: the plan, the print and the exports
 * leave them out), the note open in the editor and the one being dragged.
 * Like the garden-surface tool (`ground-draw.ts`), one editor at a time
 * holds it. Each change sets the drawing mirrors and repaints the plans.
 */

/** The editor's note: `id` null for a new one at (`x`, `z`). */
export interface NoteDraft {
  id: string | null;
  x: number;
  z: number;
  text: string;
}

export interface PlanNoteToolState {
  armed: boolean;
  hidden: boolean;
  editor: NoteDraft | null;
  drag: { id: string; at: Vec2 } | null;
}

const IDLE: PlanNoteToolState = { armed: false, hidden: false, editor: null, drag: null };
let state: PlanNoteToolState = IDLE;
const listeners = new Set<() => void>();

function update(patch: Partial<PlanNoteToolState>): void {
  const next = { ...state, ...patch };
  if (next.armed === state.armed && next.hidden === state.hidden && next.editor === state.editor && next.drag === state.drag) return;
  const repaint = next.hidden !== state.hidden || next.editor?.id !== state.editor?.id || next.drag !== state.drag;
  state = next;
  setPlanNotesHidden(state.hidden);
  setPlanNotesPaint({ picked: state.editor?.id ?? null, drag: state.drag });
  if (repaint) repaintFloorPlans();
  for (const listener of listeners) listener();
}

export function getPlanNoteTool(): PlanNoteToolState {
  return state;
}

/** Switch the tool on or off. On, the notes show; off, the editor and any drag go. */
export function setPlanNotesArmed(armed: boolean): void {
  update(armed ? { armed: true, hidden: false } : { armed: false, editor: null, drag: null });
}

/** The Show notes switch. Hiding them puts the tool away. */
export function setPlanNotesShown(shown: boolean): void {
  update(shown ? { hidden: false } : { hidden: true, armed: false, editor: null, drag: null });
}

export function openNoteEditor(draft: NoteDraft | null): void {
  update({ editor: draft });
}

export function setNoteDrag(drag: PlanNoteToolState['drag']): void {
  update({ drag });
}

/** Back to the start: the editor going away (tests, unmount). */
export function resetPlanNoteTool(): void {
  update(IDLE);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePlanNoteTool(): PlanNoteToolState {
  return useSyncExternalStore(subscribe, getPlanNoteTool, () => IDLE);
}
