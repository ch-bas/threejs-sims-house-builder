'use client';

import { lazy, Suspense } from 'react';
import { loadOptionalChunk } from '../hooks/lazy-part';

/*
 * The materials estimate (#1105) and the shopping list (#1127), loaded on
 * demand: their code is a chunk of its own that loads the first time the
 * drawer shows them, never with the editor. A failed load (offline before it
 * was cached) shows nothing in their place; it never breaks the drawer.
 */

function Nothing(): JSX.Element | null {
  return null;
}

const LazyTakeoffPanel = lazy((): Promise<{ default: () => JSX.Element | null }> =>
  loadOptionalChunk(() => import('./takeoff-panel')).then(
    (module) => ({ default: module.TakeoffPanel }),
    () => ({ default: Nothing })
  )
);

const LazyShoppingListPanel = lazy((): Promise<{ default: () => JSX.Element | null }> =>
  loadOptionalChunk(() => import('./shopping-list-panel')).then(
    (module) => ({ default: module.ShoppingListPanel }),
    () => ({ default: Nothing })
  )
);

/** Both panels, under Statistics in the drawer. */
export function PlanAndBuyPanels(): JSX.Element {
  return (
    <Suspense fallback={null}>
      <LazyTakeoffPanel />
      <LazyShoppingListPanel />
    </Suspense>
  );
}
