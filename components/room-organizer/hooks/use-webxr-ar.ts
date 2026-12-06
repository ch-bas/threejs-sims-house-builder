import { useEffect, useRef, useState } from 'react';
import { isChunkLoadError } from '../lib/chunk-reload';
import { notify } from '../lib/editor-notices';
import { t } from '../lib/i18n';
import { countEvent } from '../lib/visit-count';
import { useEvent } from './use-event';
import type { RoomLayout } from '../lib/types';
import type { ArItemPick, ArMode } from '../lib/webxr-ar';
import type { ArSessionHandle } from '../three/webxr-session';

export interface UseWebXrArResult {
  /** A session is starting or running. */
  running: boolean;
  /**
   * Start a session for the house at table scale, or one item at 1:1.
   * `returnFocus`: the button pressed, which takes the focus back when the
   * session ends (the overlay that had it is gone).
   */
  start(layout: RoomLayout, mode: ArMode, pick: ArItemPick | null, returnFocus?: HTMLElement | null): void;
}

/** What a session that didn't start tells the player: the connection only when a chunk didn't load. */
export function arStartFailureMessage(error: unknown): string {
  return isChunkLoadError(error) ? t('notices.arMakerNotLoaded') : t('webxr.startFailed');
}

/**
 * AR on Android (#1119), for the buttons the probe showed
 * (panels/webxr-ar-entry.tsx). The session code and the engine load on the
 * press (`import()`), and the session is asked for straight after them,
 * while the press still counts as the player's gesture. One session at a
 * time; a session left running ends with the editor.
 */
export function useWebXrAr(): UseWebXrArResult {
  const [running, setRunning] = useState(false);
  const busy = useRef(false);
  const handle = useRef<ArSessionHandle | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      handle.current?.end();
      handle.current = null;
    };
  }, []);

  const start = useEvent((layout: RoomLayout, mode: ArMode, pick: ArItemPick | null, returnFocus?: HTMLElement | null) => {
    const xr = navigator.xr;
    if (busy.current || !xr) return;
    busy.current = true;
    setRunning(true);
    let done = false;
    const finished = () => {
      if (done) return;
      done = true;
      busy.current = false;
      handle.current = null;
      if (!mounted.current) return;
      setRunning(false);
      if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
    };
    Promise.all([import('../three/three-runtime'), import('../three/webxr-session')])
      .then(([THREE, session]) =>
        session.startArSession(THREE, xr, {
          layout,
          mode,
          pick,
          onModelFailed: (error) => {
            console.error('AR model failed', error);
            notify(t(mode === 'item' ? 'webxr.itemFailed' : 'notices.arModelFailed'), 'error');
          },
          onEnded: finished,
        })
      )
      .then((started) => {
        if (!mounted.current) {
          started.end();
          return;
        }
        handle.current = started;
        countEvent('ar-view');
      })
      .catch((error: unknown) => {
        console.error('AR session failed to start', error);
        notify(arStartFailureMessage(error), 'error');
        finished();
      });
  });

  return { running, start };
}
