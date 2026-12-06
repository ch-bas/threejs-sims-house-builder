'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { guardCaptureLeave, useCaptureHostReady } from '../hooks/capture-host';
import { useCapture, walkRouteAvailable } from '../hooks/use-capture';
import { useT } from '../hooks/use-t';
import { CLIP_KINDS, clipSeconds, type ClipKind } from '../lib/clip-plan';
import { askConfirm } from '../lib/confirm-dialog';
import { formatNumber } from '../lib/format';
import { t as translate, type MessageId } from '../lib/i18n';
import { sharePhoto, sheetTakesFile } from '../lib/photo-album';
import { claimPhotoEscape } from '../lib/photo-mode';
import { downloadBlob } from '../lib/plan-export/download';

/** How long an outcome stays on the panel (ms). */
const MESSAGE_MS = 3000;

const CLIP_NAME: Record<ClipKind, MessageId> = {
  orbit: 'capture.orbit',
  timelapse: 'capture.timelapse',
  path: 'capture.path',
};
const CLIP_NOTE: Record<ClipKind, MessageId> = {
  orbit: 'capture.orbitNote',
  timelapse: 'capture.timelapseNote',
  path: 'capture.pathNote',
};

// A held Enter starts one clip, not one per repeat.
const noRepeat = (event: ReactKeyboardEvent) => {
  if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
};

/** Whether a made clip, not yet saved or shared, may go. */
function confirmDiscard(): Promise<boolean> {
  return askConfirm({
    title: translate('capture.discardTitle'),
    body: translate('capture.discardBody'),
    confirmLabel: translate('capture.discardConfirm'),
    danger: true,
  });
}

export interface CaptureToolsProps {
  houseId: string | undefined;
  houseName: string;
  /** The walk is on: it owns the camera, so no clip; a 360° is from the walker's eyes. */
  walking: boolean;
}

/**
 * The shutter's Record and 360° here buttons (#1118, #1120), and the panel
 * above it for the clip: its three kinds, the progress with Cancel, then
 * Save video and Share. Nothing shows until the editor hands its scene
 * over (`useCaptureHost`). The progress is shown, not spoken: the start
 * and the outcome are announced once each (`lib/announce`).
 */
export function CaptureTools({ houseId, houseName, walking }: CaptureToolsProps): JSX.Element | null {
  const t = useT();
  const ready = useCaptureHostReady();
  const capture = useCapture(houseId, houseName);
  const [open, setOpen] = useState(false);
  const [pathOk, setPathOk] = useState(true);
  const panelId = useId();
  const recordRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const saveRef = useRef<HTMLButtonElement>(null);
  const { state, message, clearMessage, cancel, discard } = capture;
  const busy = state.kind === 'recording' || state.kind === 'panorama';
  const holding = state.kind === 'clip';
  const shown = open || state.kind !== 'idle' || message !== null;
  const holdingRef = useRef(holding);
  holdingRef.current = holding;

  useEffect(() => {
    if (message === null || state.kind !== 'idle') return undefined;
    const timer = window.setTimeout(clearMessage, MESSAGE_MS);
    return () => window.clearTimeout(timer);
  }, [message, state.kind, clearMessage]);

  // Focus: Cancel while a clip records, Save once it is made, Record after.
  const wasKind = useRef(state.kind);
  useEffect(() => {
    const was = wasKind.current;
    wasKind.current = state.kind;
    if (was === state.kind) return;
    if (state.kind === 'recording') cancelRef.current?.focus({ preventScroll: true });
    else if (state.kind === 'clip') saveRef.current?.focus({ preventScroll: true });
    else if (state.kind === 'idle' && (was === 'recording' || was === 'clip')) recordRef.current?.focus({ preventScroll: true });
  }, [state.kind]);

  // A made clip isn't lost to Done without asking.
  useEffect(() => guardCaptureLeave(() => !holdingRef.current || confirmDiscard()), []);

  /** Put the made clip away, asking first; true when it went (or there was none). */
  const letClipGo = async (): Promise<boolean> => {
    if (!holdingRef.current) return true;
    if (!(await confirmDiscard())) return false;
    discard();
    return true;
  };

  // Escape stops what runs, or closes the panel (asking before a made clip
  // goes). Claims stack, so the album's or the presets' Escape comes back
  // when this one is released.
  useEffect(() => {
    if (!shown) return undefined;
    return claimPhotoEscape(() => {
      if (busy) {
        cancel();
        return;
      }
      void letClipGo().then((gone) => {
        if (!gone) return;
        setOpen(false);
        clearMessage();
        recordRef.current?.focus({ preventScroll: true });
      });
    });
    // letClipGo reads refs only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, busy, cancel, clearMessage]);

  if (!ready) return null;

  const toggle = () => {
    if (busy) return;
    void letClipGo().then((gone) => {
      if (!gone) return;
      if (!open) setPathOk(walkRouteAvailable());
      setOpen((was) => !was);
      clearMessage();
    });
  };
  const start = (kind: ClipKind) => {
    setOpen(false);
    capture.record(kind);
  };
  const percent = (fraction: number) => formatNumber(Math.round(fraction * 100));

  let panel: JSX.Element | null = null;
  if (state.kind === 'recording') {
    panel = (
      <div className="pc-photo-album-note">
        <span>{t('capture.recording', { percent: percent(state.progress) })}</span>{' '}
        <button ref={cancelRef} type="button" className="pc-tile pc-photo-bar-button" onClick={cancel}>
          {t('common.cancel')}
        </button>
      </div>
    );
  } else if (state.kind === 'panorama') {
    panel = (
      <div className="pc-photo-album-note">
        <span>{t('capture.panoramaProgress', { percent: percent(state.progress) })}</span>
      </div>
    );
  } else if (state.kind === 'clip') {
    const file = state.file;
    const sheet = sheetTakesFile(typeof navigator === 'undefined' ? undefined : navigator, file);
    panel = (
      <div className="pc-photo-album-note">
        <p style={{ margin: '0 0 6px' }}>{t('capture.clipReady')}</p>
        {state.short && <p style={{ margin: '0 0 6px' }}>{t('capture.clipShort')}</p>}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            ref={saveRef}
            type="button"
            className="pc-tile pc-tile--active pc-photo-bar-button"
            onClick={() => {
              downloadBlob(file.name, file);
              discard();
            }}
          >
            {t('capture.saveVideo')}
          </button>
          {sheet && (
            <button
              type="button"
              className="pc-tile pc-photo-bar-button"
              onClick={() => {
                // Asked in the tap: the sheet opens before anything is awaited.
                void sharePhoto(file, { shareFile: (shared) => navigator.share({ files: [shared] }), download: (saved) => downloadBlob(saved.name, saved) }).then(
                  (outcome) => {
                    if (outcome !== 'cancelled') discard();
                  }
                );
              }}
            >
              {t('panelsBView.share')}
            </button>
          )}
          <button type="button" className="pc-tile pc-photo-bar-button" onClick={() => void letClipGo()}>
            {t('common.close')}
          </button>
        </div>
      </div>
    );
  } else if (message !== null) {
    panel = <p className="pc-photo-album-note">{message()}</p>;
  } else if (open) {
    panel = (
      <>
        <div className="pc-photo-presets-grid">
          {CLIP_KINDS.map((kind) => {
            const unavailable = kind === 'path' && !pathOk;
            return (
              <button
                key={kind}
                type="button"
                className="pc-tile pc-photo-preset"
                disabled={unavailable}
                onClick={() => start(kind)}
                onKeyDown={noRepeat}
              >
                <span className="pc-photo-preset-name">{t(CLIP_NAME[kind])}</span>
                <span className="pc-photo-preset-scene">
                  {unavailable ? t('capture.noRoute') : t(CLIP_NOTE[kind], { seconds: formatNumber(clipSeconds(kind)) })}
                </span>
              </button>
            );
          })}
        </div>
        <p className="pc-photo-album-note">{t('capture.clipNote')}</p>
      </>
    );
  }

  return (
    <>
      {shown && panel && (
        <div id={panelId} className="pc-glass pc-glass--dark pc-photo-presets" role="region" aria-label={t('capture.clips')} style={{ whiteSpace: 'normal' }}>
          {panel}
        </div>
      )}
      <button
        ref={recordRef}
        type="button"
        className={`pc-tile pc-photo-bar-button pc-photo-bar-record${open ? ' pc-tile--active' : ''}`}
        disabled={busy || walking}
        title={walking ? t('capture.stopWalking') : undefined}
        aria-expanded={open}
        {...(open ? { 'aria-controls': panelId } : {})}
        onClick={toggle}
        onKeyDown={noRepeat}
      >
        {t('capture.record')}
      </button>
      <button
        type="button"
        className="pc-tile pc-photo-bar-button pc-photo-bar-360"
        disabled={busy}
        onClick={() => {
          void letClipGo().then((gone) => {
            if (!gone) return;
            setOpen(false);
            capture.panorama();
          });
        }}
        onKeyDown={noRepeat}
      >
        {t('capture.panorama')}
      </button>
    </>
  );
}
