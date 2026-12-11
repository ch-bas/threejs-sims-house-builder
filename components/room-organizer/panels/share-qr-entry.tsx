'use client';

import { useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { useRoomEditor } from '../contexts';
import { loadOptionalChunk } from '../hooks/lazy-part';
import { useT } from '../hooks/use-t';
import { handoffButtonShown } from '../lib/ar-handoff';
import { notify } from '../lib/editor-notices';
import { t as translate } from '../lib/i18n';
import { InlineIcon } from '../plotcraft/icon';
import { useImmersiveArProbe } from './webxr-ar-entry';
import type { ShareQrDialogProps } from './share-qr-dialog';
import type { ShareQrMode } from '../lib/share-qr';
import type { ComponentType } from 'react';

/*
 * The QR code entries of Export & share (#1177). The dialog and the encoder
 * are a chunk of their own, loaded on the first press; one that doesn't load
 * (offline) says so and is asked again on the next press.
 */

type Dialog = ComponentType<ShareQrDialogProps>;

/** A held Enter or Space presses once: the dialog's close hands focus back here, and repeats must not reopen it. */
function swallowRepeat(event: KeyboardEvent<HTMLButtonElement>): void {
  if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
}
let loaded: Dialog | null = null;

function useQrDialog(): { open(mode: ShareQrMode): void; dialog: JSX.Element | null } {
  const { layout } = useRoomEditor();
  const [shown, setShown] = useState<{ mode: ShareQrMode; Dialog: Dialog } | null>(null);
  const loading = useRef(false);
  const open = (mode: ShareQrMode) => {
    if (loaded) {
      setShown({ mode, Dialog: loaded });
      return;
    }
    if (loading.current) return;
    loading.current = true;
    // Optional: a failed chunk is this button's to report, not a reason to reload the page.
    loadOptionalChunk(() => import('./share-qr-dialog'))
      .then(
        (module) => {
          loaded = module.ShareQrDialog;
          setShown({ mode, Dialog: module.ShareQrDialog });
        },
        // Offline before the chunk was cached: say it's the connection.
        () => notify(translate('qr.notLoaded'), 'error')
      )
      .finally(() => {
        loading.current = false;
      });
  };
  const dialog = shown ? <shown.Dialog mode={shown.mode} layout={layout} onClose={() => setShown(null)} /> : null;
  return { open, dialog };
}

/** "QR code": the house's share link as a code, with the link to copy. */
export function ShareQrButton(): JSX.Element {
  const t = useT();
  const { isReady } = useRoomEditor();
  const { open, dialog } = useQrDialog();
  return (
    <>
      <Button onClick={() => open('share')} onKeyDown={swallowRepeat} variant="outline" size="sm" className="col-span-2 text-xs" disabled={!isReady} title={t('qr.buttonHint')}>
        <InlineIcon name="grid" />
        {t('qr.button')}
      </Button>
      {dialog}
    </>
  );
}

/**
 * "AR on your phone": where AR can't start here (no Quick Look, no WebXR),
 * a code that opens the house on a phone with AR ready. Not on a phone
 * (`.pc-usdz-file`): there is no second screen to scan it with.
 */
export function ArHandoffButton({ arView }: { arView: boolean }): JSX.Element | null {
  const t = useT();
  const { isReady } = useRoomEditor();
  // null while the probe is out: a WebXR tablet must not see the button flash.
  const webXr = useImmersiveArProbe();
  const { open, dialog } = useQrDialog();
  if (!handoffButtonShown(arView, webXr)) return null;
  return (
    <>
      <Button onClick={() => open('ar')} onKeyDown={swallowRepeat} variant="outline" size="sm" className="pc-usdz-file col-span-2 text-xs" disabled={!isReady} title={t('qr.arButtonHint')}>
        <InlineIcon name="phone" />
        {t('qr.arButton')}
      </Button>
      {dialog}
    </>
  );
}
