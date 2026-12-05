'use client';

import { lazy, Suspense } from 'react';

/*
 * The materials estimate (#1105), loaded on demand: its code is a chunk of
 * its own that loads the first time the drawer shows it, never with the
 * editor. A failed load (offline before it was cached) shows nothing in its
 * place; it never breaks the drawer.
 */

function Nothing(): JSX.Element | null {
  return null;
}

const LazyTakeoffPanel = lazy((): Promise<{ default: () => JSX.Element | null }> =>
  import('./takeoff-panel').then(
    (module) => ({ default: module.TakeoffPanel }),
    () => ({ default: Nothing })
  )
);

/** The estimate, under Statistics in the drawer. */
export function PlanAndBuyPanels(): JSX.Element {
  return (
    <Suspense fallback={null}>
      <LazyTakeoffPanel />
    </Suspense>
  );
}
