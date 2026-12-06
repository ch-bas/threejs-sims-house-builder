'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { useRoomEditor, useSelection } from '../contexts';
import { useT } from '../hooks/use-t';
import { useWebXrAr } from '../hooks/use-webxr-ar';
import { arItemFor } from '../lib/webxr-ar';
import { InlineIcon } from '../plotcraft/icon';

/**
 * AR on Android (#1119): "View in AR" puts the house on a table at 1:50,
 * "This item in AR" one selected item at 1:1 on the floor. Loaded and shown
 * only where the browser can start an `immersive-ar` session
 * (webxr-ar-entry.tsx); iPhone and iPad have Quick Look (#937).
 */
export function WebXrArButtons(): JSX.Element {
  const t = useT();
  const { layout, activeFloorIndex, isReady } = useRoomEditor();
  const { allSelectedIds } = useSelection();
  const ar = useWebXrAr();
  // The session's code, fetched while the player reads the buttons: a tap
  // that waits on the network may lose its activation before the session is
  // asked for (#1119). Its model code still loads after the session starts.
  useEffect(() => {
    import('../three/webxr-session').catch(() => {});
  }, []);
  const pick = arItemFor(layout, activeFloorIndex, allSelectedIds);
  return (
    <>
      <Button
        onClick={(event) => ar.start(layout, 'house', null, event.currentTarget)}
        variant="outline"
        size="sm"
        className="col-span-2 text-xs"
        // A press while a session starts is ignored (the hook's guard): disabling would drop focus.
        disabled={!isReady}
        aria-busy={ar.running}
        title={t('aTools.usdzHint')}
      >
        <InlineIcon name="phone" />
        {t('aTools.viewInAr')}
      </Button>
      {pick && (
        <Button
          onClick={(event) => ar.start(layout, 'item', pick, event.currentTarget)}
          variant="outline"
          size="sm"
          className="col-span-2 text-xs"
          disabled={!isReady}
          aria-busy={ar.running}
          title={t('webxr.viewItemHint')}
        >
          <InlineIcon name="box" />
          {t('webxr.viewItem')}
        </Button>
      )}
    </>
  );
}
