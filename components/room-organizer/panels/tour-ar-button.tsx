'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useRoomEditor } from '../contexts';
import { useT } from '../hooks/use-t';
import { useUsdzExport } from '../hooks/use-usdz-export';
import { useWebXrAr } from '../hooks/use-webxr-ar';
import { takeArRequest, tourArChoice } from '../lib/ar-handoff';
import { countEvent } from '../lib/visit-count';
import { InlineIcon } from '../plotcraft/icon';
import { useImmersiveArProbe } from './webxr-ar-entry';

/** A held Enter or Space presses once, not once per repeat. */
function swallowRepeat(event: KeyboardEvent<HTMLElement>): void {
  if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
}

/**
 * The AR hand-off's end on the phone (#1177): a tour opened from a desktop's
 * AR code shows "View in AR" in its bar, where the phone can do AR. With
 * Quick Look (iPhone, iPad) the model is built as soon as the house is in,
 * so the first tap is the real `rel="ar"` link Safari needs; with WebXR
 * (Android) the tap starts the session. A phone that can do neither says
 * so, as the code promised AR; a tour from a plain link shows nothing.
 */
export function TourArButton({ ready }: { ready: boolean }): JSX.Element | null {
  // Read after mount: the static export prerenders without a location.
  const [asked, setAsked] = useState(false);
  useEffect(() => setAsked(takeArRequest()), []);
  return asked ? <TourAr ready={ready} /> : null;
}

function TourAr({ ready }: { ready: boolean }): JSX.Element | null {
  const t = useT();
  const { layout, isReady } = useRoomEditor();
  const usdz = useUsdzExport(layout);
  const webXrSupported = useImmersiveArProbe();
  // Quick Look's own answer, with its wait: "no AR here" only once both checks are in.
  const [quickLook, setQuickLook] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    void import('../lib/ar-view').then(
      (ar) => {
        if (live) setQuickLook(ar.quickLookSupported());
      },
      () => {
        if (live) setQuickLook(false);
      }
    );
    return () => {
      live = false;
    };
  }, []);
  const choice = tourArChoice(quickLook, webXrSupported);
  const webXr = useWebXrAr();
  const prepared = useRef(false);
  const canPrepare = ready && isReady && usdz.arView;
  const { build } = usdz;

  // Quick Look: build once the shared house is in, so AR is one tap away.
  useEffect(() => {
    if (!canPrepare || prepared.current) return;
    prepared.current = true;
    build();
  }, [canPrepare, build]);

  // WebXR: the session's code fetched before the tap, which may lose its activation waiting on the network (#1119).
  useEffect(() => {
    if (choice === 'webxr') import('../three/webxr-session').catch(() => {});
  }, [choice]);

  if (usdz.arView) {
    if (usdz.state.kind === 'ready') {
      return (
        <a
          rel="ar"
          href={usdz.state.url}
          download={usdz.state.fileName}
          className="pc-tile pc-tour-button pc-tour-ar"
          onClick={() => countEvent('ar-view')}
          onKeyDown={swallowRepeat}
          style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, textDecoration: 'none' }}
        >
          {/* Quick Look needs an <img> first child; a static export has no image optimiser. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={usdz.state.image} alt="" width={14} height={14} />
          {t('aTools.viewInAr')}
        </a>
      );
    }
    const building = usdz.state.kind === 'building';
    return (
      <button
        type="button"
        className="pc-tile pc-tour-button pc-tour-ar"
        onKeyDown={swallowRepeat}
        disabled={!ready || !isReady}
        aria-busy={building}
        onClick={usdz.build}
      >
        {building ? t('aTools.preparing') : t('aTools.viewInAr')}
      </button>
    );
  }
  if (choice === 'pending') return null;
  if (choice === 'none') {
    return (
      // Its own line above the bar, out of the button row: the row keeps its size.
      <span role="status" className="pc-glass pc-glass--dark pc-tour-noar" data-scene-occluder="">
        {t('qr.noArHere')}
      </span>
    );
  }
  return (
    <button
      type="button"
      className="pc-tile pc-tour-button pc-tour-ar"
      onKeyDown={swallowRepeat}
      disabled={!ready || !isReady}
      aria-busy={webXr.running}
      onClick={(event) => webXr.start(layout, 'house', null, event.currentTarget)}
    >
      <InlineIcon name="phone" />
      {t('aTools.viewInAr')}
    </button>
  );
}
