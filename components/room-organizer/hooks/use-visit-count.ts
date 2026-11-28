import { useEffect, useRef, useState } from 'react';
import { countPageView, visitPath, type VisitPath } from '../lib/visit-count';

/** After the first frame, then when the page is idle: the count never competes with the start. */
const AFTER_FIRST_FRAME_MS = 1_000;
const IDLE_TIMEOUT_MS = 5_000;

/**
 * The anonymous page view (#1037), once per page load, after the first
 * frame is on screen and the page is idle. The path is taken from the
 * hash the page opened with (a share link counts as /tour), before a tour
 * can drop it; the hash itself is never sent.
 */
export function useVisitCount(firstFrameDrawn: boolean): void {
  const [path] = useState<VisitPath>(() => visitPath(typeof window === 'undefined' ? '' : window.location.hash));
  const done = useRef(false);
  useEffect(() => {
    if (!firstFrameDrawn || done.current) return undefined;
    let idle: number | null = null;
    const timer = window.setTimeout(() => {
      const run = (): void => {
        done.current = true;
        countPageView(path);
      };
      if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(run, { timeout: IDLE_TIMEOUT_MS });
      else run();
    }, AFTER_FIRST_FRAME_MS);
    return () => {
      window.clearTimeout(timer);
      if (idle !== null) window.cancelIdleCallback(idle);
    };
  }, [firstFrameDrawn, path]);
}
