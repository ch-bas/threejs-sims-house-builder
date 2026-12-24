import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from './use-t';

export interface UseHistoryOptions<T = unknown> {
  /** Debounce window for committing a snapshot, in milliseconds. */
  debounceMs?: number;
  /** Maximum number of snapshots to retain. */
  maxEntries?: number;
  /** What the step from one value to the next did, for undoLabel and redoLabel (#625). */
  describe?: (before: T, after: T) => string | null;
  /** After each undo or redo that changed something, with `describe`'s label for it (#929). */
  onStep?: (kind: 'undo' | 'redo', label: string | null) => void;
}

export interface UseHistoryResult<T = unknown> {
  canUndo: boolean;
  canRedo: boolean;
  /** What undo would take back, from `describe`; null without one or with nothing to undo. */
  undoLabel: string | null;
  /** What redo would bring back; null likewise. */
  redoLabel: string | null;
  undo(): void;
  redo(): void;
  /**
   * Drop both stacks and make `baseline` — the value now on screen, e.g. the
   * hydrated layout — the committed state, so nothing is left to undo.
   */
  clear(baseline: T): void;
  /**
   * Call right before a discrete action (delete, add, paste): commits any
   * pending edit as its own entry, and commits the action's change as soon as
   * it lands instead of merging it with whatever follows inside the debounce
   * window (#425). Streams (drag, sliders) keep the debounce.
   */
  commitNow(): void;
  /**
   * A gesture that dispatches in steps (a two-finger twist, #689) is one
   * entry however long it pauses: `holdGesture` commits any pending edit on
   * its own and stops the debounce from committing; `releaseGesture` commits
   * what the gesture changed as one entry, or with `keep` false (it ended
   * where it began) puts the value back to the start and adds nothing.
   */
  holdGesture(): void;
  releaseGesture(keep: boolean): void;
  /**
   * Forget `snapshot` and every entry newer than it, clear redo, and adopt the
   * next value change as the baseline. For abandoning a session that started
   * at `snapshot` (keyboard placement cancel, #356): call it, then apply the
   * replacement value, which must differ from the current one.
   */
  truncateTo(snapshot: T): void;
}

interface HistoryStacks<T> {
  readonly past: readonly T[];
  readonly future: readonly T[];
}

/** Each mounted history's snapshots, for `heldHistorySnapshots`. */
const mountedHistories = new Set<() => readonly unknown[]>();

/**
 * Every value the mounted histories can still bring back or hold: the undo
 * and redo steps, the last committed one and the one on screen. Read only,
 * for the clean-up of stored images and models (#1269), which must not
 * delete what an undo can name again.
 */
export function heldHistorySnapshots(): unknown[] {
  return [...mountedHistories].flatMap((read) => read());
}

/**
 * Snapshot-based undo/redo. Watches `value`, and when it settles (no further
 * changes for `debounceMs`), commits a snapshot to the past stack. `undo`
 * replays the most recent snapshot via `apply`; `redo` walks back forward.
 *
 * The hook is "external state" friendly — it doesn't own the state, the
 * caller does. That keeps it composable with reducers, contexts, etc.
 *
 * Both stacks live in one state value, and undo/redo compute the next stacks
 * outside the setState updater — StrictMode double-invokes updaters, so side
 * effects inside them (apply, ref writes) would corrupt the stacks in dev.
 */
export function useHistory<T>(value: T, apply: (snapshot: T) => void, options: UseHistoryOptions<T> = {}): UseHistoryResult<T> {
  const { debounceMs = 600, maxEntries = 50, describe, onStep } = options;
  // Read at the step, so a caller's inline callbacks don't re-make undo/redo.
  const stepRef = useRef({ describe, onStep });
  stepRef.current = { describe, onStep };
  const reportStep = useCallback((kind: 'undo' | 'redo', before: T, after: T): void => {
    const { describe: label, onStep: report } = stepRef.current;
    report?.(kind, label ? label(before, after) : null);
  }, []);

  const [stacks, setStacks] = useState<HistoryStacks<T>>({ past: [], future: [] });
  // The source of truth, so event handlers read the current stacks without
  // going through an updater function; `stacks` only drives re-renders. Every
  // write sets the ref first. It is NOT re-synced from `stacks` on render: a
  // store update renders at sync priority, ahead of a setStacks queued outside
  // a discrete event (an import resumes after `await file.text()`), and that
  // render would hand the ref the stale stacks and lose a commit (#555).
  const stacksRef = useRef(stacks);
  const valueRef = useRef(value);
  valueRef.current = value;
  const lastCommittedRef = useRef<T>(value);
  useEffect(() => {
    const read = (): readonly unknown[] => [...stacksRef.current.past, ...stacksRef.current.future, lastCommittedRef.current, valueRef.current];
    mountedHistories.add(read);
    return () => {
      mountedHistories.delete(read);
    };
  }, []);
  // Adopt the next value change as the baseline instead of diffing it. Only
  // armed from event handlers (undo/redo/truncateTo), whose apply lands in the
  // very next render — never from mount-time effects, where StrictMode's
  // effect replay could consume it against a stale value (#354).
  const skipNextRef = useRef(false);
  // Bumped by clear()/truncateTo(): a debounce timer scheduled before either
  // must not push a snapshot that predates it (#354).
  const generationRef = useRef(0);
  // Set by commitNow(): commit the next change immediately (#425).
  const discreteRef = useRef(false);
  const discreteTimerRef = useRef<number | undefined>(undefined);
  // Set by holdGesture(): the debounce waits for releaseGesture().
  const holdingRef = useRef(false);

  const commit = useCallback(
    (next: T) => {
      const past = [...stacksRef.current.past, lastCommittedRef.current];
      const trimmed = past.length > maxEntries ? past.slice(past.length - maxEntries) : past;
      stacksRef.current = { past: trimmed, future: [] };
      setStacks(stacksRef.current);
      lastCommittedRef.current = next;
    },
    [maxEntries]
  );

  useEffect(() => {
    if (skipNextRef.current) {
      skipNextRef.current = false;
      lastCommittedRef.current = value;
      return undefined;
    }
    if (Object.is(value, lastCommittedRef.current)) return undefined;
    if (holdingRef.current) return undefined;

    if (discreteRef.current) {
      discreteRef.current = false;
      window.clearTimeout(discreteTimerRef.current);
      commit(value);
      return undefined;
    }

    const generation = generationRef.current;
    const timer = window.setTimeout(() => {
      if (generation !== generationRef.current) return;
      commit(value);
    }, debounceMs);

    return () => window.clearTimeout(timer);
  }, [value, debounceMs, commit]);

  useEffect(() => () => window.clearTimeout(discreteTimerRef.current), []);

  const undo = useCallback(() => {
    const { past, future } = stacksRef.current;

    // An edit still inside the debounce window hasn't been committed yet.
    // Undo it back to the last committed snapshot — without this, the pending
    // edit would be discarded and undo would jump one step too far. While
    // skipNextRef is armed the divergence is a not-yet-adopted baseline
    // (undo/redo), not a pending edit. The pending edit started a new branch,
    // so it is the only valid redo: whatever `future` held was abandoned the
    // moment it was made, as commit() and redo()'s guard agree (#546).
    if (!skipNextRef.current && !Object.is(valueRef.current, lastCommittedRef.current)) {
      const undone = valueRef.current;
      stacksRef.current = { past, future: [undone] };
      setStacks(stacksRef.current);
      skipNextRef.current = true;
      apply(lastCommittedRef.current);
      reportStep('undo', lastCommittedRef.current, undone);
      return;
    }

    if (past.length === 0) return;
    const last = past[past.length - 1];
    if (last === undefined) return;
    const undone = lastCommittedRef.current;
    stacksRef.current = { past: past.slice(0, -1), future: [...future, undone] };
    setStacks(stacksRef.current);
    skipNextRef.current = true;
    lastCommittedRef.current = last;
    apply(last);
    reportStep('undo', last, undone);
  }, [apply, reportStep]);

  const redo = useCallback(() => {
    const { past, future } = stacksRef.current;

    // A fresh edit still inside the debounce window hasn't been committed yet,
    // and it will clear `future` when it commits. Redoing now would apply a
    // stale snapshot and destroy that pending edit. Mirror the undo-side
    // guard: while a pending edit exists, drop the stale future and treat redo
    // as a no-op. While skipNextRef is armed the divergence is a
    // not-yet-adopted baseline (undo/redo), not a pending edit.
    if (!skipNextRef.current && !Object.is(valueRef.current, lastCommittedRef.current)) {
      if (future.length > 0) {
        stacksRef.current = { past, future: [] };
        setStacks(stacksRef.current);
      }
      return;
    }

    if (future.length === 0) return;
    const next = future[future.length - 1];
    if (next === undefined) return;
    const from = lastCommittedRef.current;
    stacksRef.current = { past: [...past, from], future: future.slice(0, -1) };
    setStacks(stacksRef.current);
    skipNextRef.current = true;
    lastCommittedRef.current = next;
    apply(next);
    reportStep('redo', from, next);
  }, [apply, reportStep]);

  // The baseline is explicit rather than "whatever value arrives next": the
  // hydration dispatch and this call happen inside a mount effect, and
  // StrictMode (dev) replays the commit effect with the pre-hydration value
  // in between — a one-shot "adopt next" flag got consumed by that replay and
  // the default house landed on the undo stack (#354).
  const clear = useCallback((baseline: T) => {
    generationRef.current += 1;
    stacksRef.current = { past: [], future: [] };
    setStacks(stacksRef.current);
    skipNextRef.current = false;
    discreteRef.current = false;
    holdingRef.current = false;
    lastCommittedRef.current = baseline;
  }, []);

  const commitNow = useCallback(() => {
    if (!skipNextRef.current && !Object.is(valueRef.current, lastCommittedRef.current)) {
      generationRef.current += 1;
      commit(valueRef.current);
    }
    discreteRef.current = true;
    // A refused action (no value change) must not leave the flag armed for an
    // unrelated later edit.
    window.clearTimeout(discreteTimerRef.current);
    discreteTimerRef.current = window.setTimeout(() => {
      discreteRef.current = false;
    }, debounceMs);
  }, [commit, debounceMs]);

  const holdGesture = useCallback(() => {
    if (!skipNextRef.current && !Object.is(valueRef.current, lastCommittedRef.current)) {
      generationRef.current += 1;
      commit(valueRef.current);
    }
    discreteRef.current = false;
    window.clearTimeout(discreteTimerRef.current);
    holdingRef.current = true;
  }, [commit]);

  const releaseGesture = useCallback(
    (keep: boolean) => {
      if (!holdingRef.current) return;
      holdingRef.current = false;
      if (skipNextRef.current || Object.is(valueRef.current, lastCommittedRef.current)) return;
      if (keep) {
        generationRef.current += 1;
        commit(valueRef.current);
        return;
      }
      skipNextRef.current = true;
      apply(lastCommittedRef.current);
    },
    [commit, apply]
  );

  const truncateTo = useCallback((snapshot: T) => {
    const { past } = stacksRef.current;
    const index = past.lastIndexOf(snapshot);
    // Not in `past`: either nothing newer was committed (it is still the
    // baseline) or it was trimmed off the bottom, so every entry is newer.
    const kept = index >= 0 ? past.slice(0, index) : Object.is(snapshot, lastCommittedRef.current) ? past : [];
    generationRef.current += 1;
    stacksRef.current = { past: kept, future: [] };
    setStacks(stacksRef.current);
    discreteRef.current = false;
    holdingRef.current = false;
    skipNextRef.current = true;
  }, []);

  // A pending uncommitted edit is undoable too (back to the last committed
  // snapshot), so canUndo can't rely on the past stack alone.
  const pendingEdit = !skipNextRef.current && !Object.is(value, lastCommittedRef.current);
  const canUndo = stacks.past.length > 0 || pendingEdit;
  // Symmetric to redo()'s guard: a pending edit invalidates the (stale) future
  // stack, so redo must report disabled until that edit commits.
  const canRedo = stacks.future.length > 0 && !pendingEdit;
  // The step each would take, seen from the last committed snapshot; undo
  // takes a pending edit back first, as undo() does.
  const committed = lastCommittedRef.current;
  const previous = pendingEdit ? committed : stacks.past.at(-1);
  const undoTo = pendingEdit ? value : committed;
  const next = stacks.future.at(-1);
  // The labels are words: a language switch says them again (#1040).
  useLanguage();
  const undoLabel = describe && previous !== undefined ? describe(previous, undoTo) : null;
  const redoLabel = describe && canRedo && next !== undefined ? describe(committed, next) : null;

  return useMemo(
    () => ({ canUndo, canRedo, undoLabel, redoLabel, undo, redo, clear, commitNow, holdGesture, releaseGesture, truncateTo }),
    [canUndo, canRedo, undoLabel, redoLabel, undo, redo, clear, commitNow, holdGesture, releaseGesture, truncateTo]
  );
}
