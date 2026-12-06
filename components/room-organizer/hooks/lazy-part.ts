import { createElement, useEffect, useState, useSyncExternalStore, type ComponentType } from 'react';

/*
 * A piece of the editor that loads on first use, as a chunk of its own, so
 * it stays out of the editor's first download (the bundle budget, #732).
 * Unlike React.lazy, a part that has loaded renders at once, with no
 * suspended frame: the pieces are fetched when the page is idle after the
 * first frame (`preloadLazyParts`), so by the time a drawer tab, a popover
 * or a dialog shows them they are already there. Until then, and when the
 * load fails (offline before it was cached), the part shows nothing in its
 * place and the next use tries again; it never breaks what holds it.
 */

export interface LazyPart<M> {
  /** Starts the load (once); resolves to the module, or null when it failed. */
  preload(): Promise<M | null>;
  /** The module once loaded, else null. */
  loaded(): M | null;
  subscribe(listener: () => void): () => void;
}

const parts: LazyPart<unknown>[] = [];

/** A part loaded by `load` (a plain `import()` of its module). */
export function lazyPart<M>(load: () => Promise<M>): LazyPart<M> {
  let ready: M | null = null;
  let pending: Promise<M | null> | null = null;
  const listeners = new Set<() => void>();
  const part: LazyPart<M> = {
    preload() {
      if (ready !== null) return Promise.resolve(ready);
      pending ??= load().then(
        (loadedModule) => {
          ready = loadedModule;
          for (const listener of [...listeners]) listener();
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

const noModule = (): null => null;

/** The part's module, re-rendering once it has loaded; asks for it while it hasn't and is `wanted`. */
export function useLazyPart<M>(part: LazyPart<M>, wanted = true): M | null {
  const ready = useSyncExternalStore(part.subscribe, part.loaded, noModule);
  useEffect(() => {
    if (ready === null && wanted) void part.preload();
  }, [ready, part, wanted]);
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
 * Fetches the parts once the first frame is drawn and the page is idle.
 * Returns whether the first frame has been drawn (it stays true from then on).
 */
export function useLazyPartsWhenIdle(firstFrameDrawn: boolean): boolean {
  const [drawn, setDrawn] = useState(firstFrameDrawn);
  if (firstFrameDrawn && !drawn) setDrawn(true);
  useEffect(() => {
    if (!drawn) return undefined;
    if (typeof window.requestIdleCallback !== 'function') {
      const timer = window.setTimeout(preloadLazyParts, 1_000);
      return () => window.clearTimeout(timer);
    }
    const idle = window.requestIdleCallback(preloadLazyParts, { timeout: IDLE_TIMEOUT_MS });
    return () => window.cancelIdleCallback(idle);
  }, [drawn]);
  return drawn;
}
