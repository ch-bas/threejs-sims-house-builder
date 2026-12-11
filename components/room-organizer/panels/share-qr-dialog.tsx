'use client';

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useDialogFocus } from '../hooks/use-dialog-focus';
import { useT } from '../hooks/use-t';
import { formatNumber } from '../lib/format';
import { shareQrView, type ShareQrMode, type ShareQrView } from '../lib/share-qr';
import { Icon } from '../plotcraft/icon';
import type { RoomLayout } from '../lib/types';

export interface ShareQrDialogProps {
  mode: ShareQrMode;
  layout: RoomLayout;
  onClose(): void;
}

/** Three CSS pixels a module where there is room, so a large code still scans off a screen. */
function codeWidth(modules: number): string {
  return `min(100%, ${Math.max(240, Math.min(560, modules * 3))}px, 62dvh)`;
}

/** A held Enter or Space presses once, not once per repeat. */
function swallowRepeat(event: ReactKeyboardEvent<HTMLButtonElement>): void {
  if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
}

/**
 * The house's link as a QR code (#1177): Share shows the link itself, the
 * AR hand-off the link that opens with AR ready on a phone. The code is
 * always dark modules on white with its quiet zone, whatever the theme, so
 * a camera reads it; a link too long for any code says so instead.
 */
export function ShareQrDialog({ mode, layout, onClose }: ShareQrDialogProps): JSX.Element {
  const t = useT();
  const dialogRef = useRef<HTMLDivElement>(null);
  const backdropPressRef = useRef(false);
  const [view, setView] = useState<ShareQrView>({ kind: 'working' });
  const [copied, setCopied] = useState(false);
  const linkRef = useRef<HTMLInputElement>(null);

  useDialogFocus(true, dialogRef, { onEscape: onClose, trap: true, takeFocus: true });

  useEffect(() => {
    let live = true;
    const origin = window.location.origin + window.location.pathname;
    shareQrView(layout, origin, mode).then(
      (next) => {
        if (live) setView(next);
      },
      (error: unknown) => {
        console.error('QR code failed', error);
        if (live) setView({ kind: 'failed' });
      }
    );
    return () => {
      live = false;
    };
  }, [layout, mode]);

  const copy = () => {
    if (view.kind !== 'code') return;
    const select = () => linkRef.current?.select();
    if (typeof navigator.clipboard?.writeText !== 'function') {
      select();
      return;
    }
    navigator.clipboard.writeText(view.url).then(() => setCopied(true), select);
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    // Escape and Tab belong to useDialogFocus; nothing else reaches the editor.
    if (event.key === 'Escape' || event.key === 'Tab') return;
    event.stopPropagation();
  };

  const titleId = 'pc-share-qr-title';
  const dialog = (
    <div
      onPointerDown={(event) => {
        backdropPressRef.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        const fromBackdrop = backdropPressRef.current && event.target === event.currentTarget;
        backdropPressRef.current = false;
        if (fromBackdrop) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(20, 30, 40, 0.45)',
        display: 'grid',
        placeItems: 'center',
        // Above the drawer (40) and the welcome modal (60), under a confirm (70).
        zIndex: 65,
        padding: 12,
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="pc-glass pc-glass--dark"
        onKeyDown={onKeyDown}
        style={{
          width: view.kind === 'code' ? `calc(${codeWidth(view.modules)} + 40px)` : 'min(400px, 100%)',
          minWidth: 'min(300px, 100%)',
          maxWidth: '100%',
          maxHeight: 'calc(100dvh - 24px)',
          overflowY: 'auto',
          padding: '16px 20px 18px',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          outline: 'none',
          color: 'var(--pc-paper)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <h2 id={titleId} style={{ margin: 0, fontFamily: 'var(--pc-font-display)', fontWeight: 700, fontSize: 16 }}>
            {t(mode === 'ar' ? 'qr.arTitle' : 'qr.shareTitle')}
          </h2>
          <button type="button" className="pc-tile" aria-label={t('common.close')} title={t('common.close')} onKeyDown={swallowRepeat} onClick={onClose} style={CLOSE}>
            <Icon name="close" size={16} />
          </button>
        </div>

        {view.kind === 'working' && (
          <p role="status" style={TEXT}>
            {t('qr.preparing')}
          </p>
        )}
        {view.kind === 'too-long' && (
          <p role="alert" style={TEXT}>
            {t('qr.tooLong', { length: formatNumber(view.length), max: formatNumber(view.max) })}
          </p>
        )}
        {view.kind === 'too-large' && (
          <p role="alert" style={TEXT}>
            {t('qr.tooLargeForLink')}
          </p>
        )}
        {view.kind === 'failed' && (
          <p role="alert" style={TEXT}>
            {t('qr.failed')}
          </p>
        )}
        {view.kind === 'code' && (
          <>
            <p style={TEXT}>{t(mode === 'ar' ? 'qr.arHint' : 'qr.shareHint')}</p>
            {/* Dark on white with its quiet zone in every theme: a camera needs the contrast. */}
            <svg
              role="img"
              aria-label={t('qr.codeLabel')}
              viewBox={`0 0 ${view.modules} ${view.modules}`}
              shapeRendering="crispEdges"
              style={{ display: 'block', width: codeWidth(view.modules), height: 'auto', alignSelf: 'center', borderRadius: 6, background: '#fff' }}
            >
              <rect width={view.modules} height={view.modules} fill="#fff" />
              <path d={view.path} fill="#000" />
            </svg>
            {view.strippedFloorPlan && <p style={TEXT}>{t('qr.planLeftOut')}</p>}
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                ref={linkRef}
                readOnly
                value={view.url}
                aria-label={t('qr.linkLabel')}
                onFocus={(event) => event.currentTarget.select()}
                style={LINK}
              />
              <button type="button" className="pc-tile" onKeyDown={swallowRepeat} onClick={copy} style={COPY}>
                <Icon name={copied ? 'check' : 'copy'} size={14} aria-hidden />
                {t(copied ? 'qr.linkCopied' : 'qr.copyLink')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
  return createPortal(dialog, document.body);
}

const TEXT: CSSProperties = { margin: 0, fontSize: 13, lineHeight: 1.45, color: 'var(--pc-paper-soft)' };

const CLOSE: CSSProperties = {
  width: 36,
  height: 36,
  display: 'grid',
  placeItems: 'center',
  borderRadius: 12,
  cursor: 'pointer',
  flexShrink: 0,
};

const LINK: CSSProperties = {
  flex: '1 1 auto',
  minWidth: 0,
  height: 36,
  padding: '0 10px',
  borderRadius: 10,
  border: '1px solid rgba(255,255,255,0.18)',
  background: 'rgba(0,0,0,0.25)',
  color: 'var(--pc-paper)',
  fontSize: 12,
};

const COPY: CSSProperties = {
  height: 36,
  padding: '0 12px',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  borderRadius: 10,
  fontSize: 12,
  fontWeight: 600,
  whiteSpace: 'nowrap',
  flexShrink: 0,
};
