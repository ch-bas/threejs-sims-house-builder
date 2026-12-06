'use client';

import { lazy, Suspense, useEffect, useState } from 'react';

/*
 * AR on Android (#1119), as small as it can be in the editor's first load:
 * the probe runs after mount and loads nothing where the browser has no
 * `navigator.xr`; the buttons and everything behind them are a chunk of
 * their own, loaded only once `immersive-ar` is supported. A failed load
 * shows nothing; it never breaks the drawer.
 */

function Nothing(): JSX.Element | null {
  return null;
}

const LazyButtons = lazy((): Promise<{ default: () => JSX.Element | null }> =>
  import('./webxr-ar-buttons').then(
    (module) => ({ default: module.WebXrArButtons }),
    () => ({ default: Nothing })
  )
);

/** Whether this browser can start an `immersive-ar` session; false until the probe says yes. */
export function useImmersiveArSupported(): boolean {
  const [supported, setSupported] = useState(false);
  useEffect(() => {
    // Read after mount: the static export prerenders without a navigator.
    if (typeof navigator === 'undefined' || !navigator.xr) return;
    let live = true;
    import('../lib/webxr-ar')
      .then((ar) => ar.immersiveArSupported())
      .then(
        (yes) => {
          if (live) setSupported(yes);
        },
        () => {}
      );
    return () => {
      live = false;
    };
  }, []);
  return supported;
}

/** The WebXR AR buttons where the browser offers `immersive-ar`; nothing elsewhere. */
export function WebXrArEntry(): JSX.Element | null {
  const supported = useImmersiveArSupported();
  if (!supported) return null;
  return (
    <Suspense fallback={null}>
      <LazyButtons />
    </Suspense>
  );
}
