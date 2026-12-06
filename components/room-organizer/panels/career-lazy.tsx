'use client';

import { lazy, useEffect } from 'react';
import { loadOptionalChunk } from '../hooks/lazy-part';
import { useAppMode } from '../hooks/use-app-mode';
import type { CareerPanelProps } from './career-panel';
import type { UseMoveInRevealOptions } from '../hooks/use-move-in-reveal';

/*
 * The architect career, loaded on demand (#1036): its cards, the offers,
 * the move-in day with the critic and the reveal's driver (`career-layer`),
 * and the career screen in the drawer (`career-panel`) are chunks of their
 * own. They load in game mode only, once the editor's first frame is on
 * screen; the career screen when the page is next idle. Free build loads
 * none of them. A failed load (offline before they were cached) shows no
 * career on the scene until the page is reloaded; it never breaks the editor.
 */

type LayerModule = typeof import('./career-layer');
type PanelModule = typeof import('./career-panel');

let layer: Promise<LayerModule> | null = null;
let panel: Promise<PanelModule> | null = null;

function loadLayer(): Promise<LayerModule> {
  layer ??= loadOptionalChunk(() => import('./career-layer')).catch((error: unknown) => {
    layer = null;
    throw error;
  });
  return layer;
}

function loadPanel(): Promise<PanelModule> {
  panel ??= loadOptionalChunk(() => import('./career-panel')).catch((error: unknown) => {
    panel = null;
    throw error;
  });
  return panel;
}

function Nothing(): null {
  return null;
}

/** A lazy component from one of the career's chunks; nothing on screen when it can't load. */
function fromChunk<M, P extends object>(load: () => Promise<M>, pick: (module: M) => React.ComponentType<P>): React.LazyExoticComponent<React.ComponentType<P>> {
  return lazy(() =>
    load().then(
      (module) => ({ default: pick(module) }),
      () => ({ default: Nothing as React.ComponentType<P> })
    )
  );
}

export const LazyCareerSceneCards = fromChunk<LayerModule, object>(loadLayer, (module) => module.CareerSceneCards);
export const LazyCareerReveal = fromChunk<LayerModule, UseMoveInRevealOptions>(loadLayer, (module) => module.CareerReveal);
export const LazyCareerOffers = fromChunk<LayerModule, object>(loadLayer, (module) => module.CareerOffers);
export const LazyCareerPanel = fromChunk<PanelModule, CareerPanelProps>(loadPanel, (module) => module.CareerPanel);

/** After the first frame, then when the page is idle: the career screen never competes with the start. */
const IDLE_TIMEOUT_MS = 5_000;

/**
 * Whether the career's scene chunk may mount: game mode, with the first
 * frame on screen. Also fetches the career screen's chunk once the page is
 * idle, so the drawer's Manage tab opens with it.
 */
export function useCareerChunks(firstFrameDrawn: boolean): boolean {
  const game = useAppMode() === 'game';
  const shown = game && firstFrameDrawn;
  useEffect(() => {
    if (!shown) return undefined;
    const fetch = (): void => {
      loadPanel().catch(() => undefined);
    };
    if (typeof window.requestIdleCallback !== 'function') {
      const timer = window.setTimeout(fetch, 1_000);
      return () => window.clearTimeout(timer);
    }
    const idle = window.requestIdleCallback(fetch, { timeout: IDLE_TIMEOUT_MS });
    return () => window.cancelIdleCallback(idle);
  }, [shown]);
  return shown;
}
