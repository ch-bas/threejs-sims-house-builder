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

// The probe's answer for the page: a device's support doesn't change between
// openings of the Manage tab, so the buttons don't pop in on each one.
let probe: Promise<boolean> | null = null;
let known: boolean | null = null;

function probeImmersiveAr(): Promise<boolean> {
  probe ??= import('../lib/webxr-ar')
    .then((ar) => ar.immersiveArSupported())
    .catch(() => {
      // A chunk that didn't load (offline) is asked again next time.
      probe = null;
      return false;
    })
    .then((yes) => {
      if (probe) known = yes;
      return yes;
    });
  return probe;
}

/** Tests only: forget the probe's answer. */
export function resetArProbeForTests(): void {
  probe = null;
  known = null;
}

/** Whether this browser can start an `immersive-ar` session; false until the probe says yes. */
export function useImmersiveArSupported(): boolean {
  const [supported, setSupported] = useState(() => known === true);
  useEffect(() => {
    // Read after mount: the static export prerenders without a navigator.
    if (known !== null || typeof navigator === 'undefined' || !navigator.xr) return;
    let live = true;
    void probeImmersiveAr().then((yes) => {
      if (live) setSupported(yes);
    });
    return () => {
      live = false;
    };
  }, []);
  return supported;
}

/**
 * The probe's answer with its wait (#1177): null while it is out, so a
 * caller can show nothing rather than guess; false at once without `navigator.xr`.
 */
export function useImmersiveArProbe(): boolean | null {
  const [answer, setAnswer] = useState<boolean | null>(() => known);
  useEffect(() => {
    if (known !== null) {
      setAnswer(known);
      return undefined;
    }
    if (typeof navigator === 'undefined' || !navigator.xr) {
      setAnswer(false);
      return undefined;
    }
    let live = true;
    void probeImmersiveAr().then((yes) => {
      if (live) setAnswer(yes);
    });
    return () => {
      live = false;
    };
  }, []);
  return answer;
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
