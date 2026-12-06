'use client';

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
  const pick = arItemFor(layout, activeFloorIndex, allSelectedIds);
  return (
    <>
      <Button
        onClick={() => ar.start(layout, 'house', null)}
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
          onClick={() => ar.start(layout, 'item', pick)}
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
