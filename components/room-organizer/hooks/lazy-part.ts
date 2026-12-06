import { createElement, useEffect, useState, useSyncExternalStore, type ComponentType } from 'react';
import { OPTIONAL_CHUNK_ATTRIBUTE } from '../lib/language-boot';

/*
 * A piece of the editor that loads on first use, as a chunk of its own, so
 * it stays out of the editor's first download (the bundle budget, #732).
 * Unlike React.lazy, a part that has loaded renders at once, with no
 * suspended frame: the pieces are fetched when the page is idle after the
 * first frame (`preloadLazyParts`), so by the time a drawer tab, a popover
 * or a dialog shows them they are already there. A part mounted before the
 * first frame waits for it: nothing competes with the start. Until it is
 * there, and when the load fails (offline before it was cached), the part
 * shows nothing in its place and a later use tries again; it never breaks
 * what holds it, and its failed <script> never sets off the page's chunk
 * recovery reload (`loadOptionalChunk`).
 */

/**
 * Runs `start` (an `import()`) with the chunk <script>s it adds marked
 * optional, as `lib/language` does for a dictionary: app/chunk-recovery then
 * leaves their failure to the caller instead of reloading the page. Webpack
 * adds the scripts while `import()` runs, before its first await, so the
 * scripts that appear during the synchronous call are the chunk's.
 */
export function loadOptionalChunk<T>(start: () => Promise<T>): Promise<T> {
  if (typeof document === 'undefined') return start();
  const before = new Set(document.getElementsByTagName('script'));
  const loading = start();
  for (const script of document.getElementsByTagName('script')) {
    if (!before.has(script)) script.setAttribute(OPTIONAL_CHUNK_ATTRIBUTE, '');
  }
  return loading;
}

export interface LazyPart<M> {
  /** Starts the load (once at a time); resolves to the module, or null when it failed. */
  preload(): Promise<M | null>;
  /** The module once loaded, else null. */
  loaded(): M | null;
  /** Called when the module lands. */
  subscribe(listener: () => void): () => void;
}

const parts: LazyPart<unknown>[] = [];

/** A part loaded by `load` (a plain `import()` of its module). */
export function lazyPart<M>(load: () => Promise<M>): LazyPart<M> {
  let ready: M | null = null;
  let pending: Promise<M | null> | null = null;
  const listeners = new Set<() => void>();
  const tell = (): void => {
    for (const listener of [...listeners]) listener();
  };
  const part: LazyPart<M> = {
    preload() {
      if (ready !== null) return Promise.resolve(ready);
      pending ??= loadOptionalChunk(load).then(
        (loadedModule) => {
          ready = loadedModule;
          tell();
          return loadedModule;
        },
        () => {
          pending = null;
          return null;
        }
      );
      return pending;
    },
    loaded: () => ready,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  parts.push(part as LazyPart<unknown>);
  return part;
}

// --- The first frame: parts mounted before it wait for it ---
let firstFrame = false;
const frameListeners = new Set<() => void>();

function subscribeFirstFrame(listener: () => void): () => void {
  frameListeners.add(listener);
  return () => {
    frameListeners.delete(listener);
  };
}

const firstFrameUp = (): boolean => firstFrame;
const notYet = (): boolean => false;

function markFirstFrame(): void {
  if (firstFrame) return;
  firstFrame = true;
  for (const listener of [...frameListeners]) listener();
}

const noModule = (): null => null;

/**
 * The part's module, re-rendering once it has loaded. While it hasn't, and
 * it is `wanted`, it is asked for once the editor's first frame is up; after
 * a failed load, again whenever `retryKey` changes (an edit, a view change),
 * never in a loop.
 */
export function useLazyPart<M>(part: LazyPart<M>, wanted = true, retryKey?: unknown): M | null {
  const ready = useSyncExternalStore(part.subscribe, part.loaded, noModule);
  const started = useSyncExternalStore(subscribeFirstFrame, firstFrameUp, notYet);
  useEffect(() => {
    if (ready === null && wanted && started) void part.preload();
  }, [ready, part, wanted, started, retryKey]);
  return ready;
}

/** A component from a part: nothing on screen until its module is there. */
export function lazyComponent<M, P extends object>(part: LazyPart<M>, pick: (module: M) => ComponentType<P>): (props: P) => JSX.Element | null {
  function LazyComponent(props: P): JSX.Element | null {
    const ready = useLazyPart(part);
    return ready === null ? null : createElement(pick(ready), props);
  }
  return LazyComponent;
}

/** Fetches every part made so far: called once the editor's first frame is up and the page is idle. */
export function preloadLazyParts(): void {
  for (const part of parts) void part.preload();
}

/** After the first frame, then when the page is idle: the parts never compete with the start. */
const IDLE_TIMEOUT_MS = 5_000;

/**
 * Marks the first frame (mounted parts may load from then on) and fetches
 * every part once the page is idle. Returns whether the first frame has been
 * drawn (it stays true from then on).
 */
export function useLazyPartsWhenIdle(firstFrameDrawn: boolean): boolean {
  const [drawn, setDrawn] = useState(firstFrameDrawn);
  if (firstFrameDrawn && !drawn) setDrawn(true);
  useEffect(() => {
    if (!drawn) return undefined;
    markFirstFrame();
    if (typeof window.requestIdleCallback !== 'function') {
      const timer = window.setTimeout(preloadLazyParts, 1_000);
      return () => window.clearTimeout(timer);
    }
    const idle = window.requestIdleCallback(preloadLazyParts, { timeout: IDLE_TIMEOUT_MS });
    return () => window.cancelIdleCallback(idle);
  }, [drawn]);
  return drawn;
}

/** Tests only: as if the editor's first frame were up. */
export function markFirstFrameForTests(): void {
  markFirstFrame();
}
