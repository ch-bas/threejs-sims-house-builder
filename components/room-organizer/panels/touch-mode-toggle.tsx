'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { useViewSettings } from '../contexts';
import { settleCameraMove } from '../hooks/use-camera-presets';
import { useTopBarSlot } from '../hooks/use-edge-var';
import { useT } from '../hooks/use-t';
import { Icon, type PlotcraftIconName } from '../plotcraft/icon';
import { capsTracking, tightLine } from '../plotcraft/type-floor';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

type TouchMode = 'orbit' | 'pan';

// THREE.TOUCH enum values, inlined to avoid importing the Three.js runtime into
// this presentational panel: ROTATE = 0, PAN = 1, DOLLY_PAN = 2.
const TOUCH_ROTATE = 0;
const TOUCH_PAN = 1;
const TOUCH_DOLLY_PAN = 2;

export interface TouchModeToggleProps {
  controlsRef: MutableRefObject<OrbitControls | null>;
  isReady: boolean;
  onFit(): void;
}

export function TouchModeToggle({ controlsRef, isReady, onFit }: TouchModeToggleProps): JSX.Element {
  const t = useT();
  const view = useViewSettings('showMinimap', 'view2D', 'walkthroughMode');
  const [mode, setMode] = useState<TouchMode>('orbit');
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  // The walkthrough has no orbit camera to drive: its HUD has a stick (#446).
  const shown = isTouchDevice && !view.view2D && !view.walkthroughMode;
  // Short screens place the buttons in the top bar's free strip (globals.css).
  useTopBarSlot(rootRef, shown);

  useEffect(() => {
    const isTouch =
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      window.matchMedia('(pointer: coarse)').matches;
    setIsTouchDevice(isTouch);
  }, []);

  const applyMode = useCallback((m: TouchMode) => {
    const controls = controlsRef.current;
    if (!controls) return;
    // Touch gestures read controls.touches (not mouseButtons). A one-finger
    // drag either rotates the camera (orbit) or pans it (center); two fingers
    // always pinch-dolly + pan. mouseButtons is left at its OrbitControls
    // defaults so the desktop pointer-drag interaction is unaffected.
    controls.touches = {
      ONE: (m === 'pan' ? TOUCH_PAN : TOUCH_ROTATE) as never,
      TWO: TOUCH_DOLLY_PAN as never,
    };
  }, [controlsRef]);

  useEffect(() => {
    // Apply once the scene (and therefore controlsRef) is live, rather than
    // racing the renderer with a fixed setTimeout.
    if (!isReady) return;
    applyMode(mode);
  }, [mode, isReady, applyMode]);

  const handleZoom = (direction: '+' | '-') => {
    const controls = controlsRef.current;
    if (!controls) return;
    // A Fit still gliding lands first, or its next frame undoes the zoom.
    settleCameraMove(controls);
    const camera = controls.object;
    const offset = camera.position.clone().sub(controls.target);
    offset.multiplyScalar(direction === '+' ? 0.75 : 1.3);
    camera.position.copy(controls.target).add(offset);
    controls.update();
  };

  // The buttons drive the 3D camera, which is hidden in the 2D top-down view —
  // same reasoning as the camera pad (#220).
  if (!shown) return <></>;

  return (
    // Anchored under the top-right pills instead of at 50%, where it landed on
    // the stacked mobile HUD (#300). Placement and column/row direction are
    // per-breakpoint in globals.css, which also steps it clear of the minimap.
    // zIndex stays below the HUD (25) and the item bottom sheet (36): wherever
    // the viewport is too small to keep them apart, the panels win the tap.
    <div
      ref={rootRef}
      // Taps between the buttons reach the scene; the buttons take their own.
      className="pointer-events-none pc-touch-controls"
      data-scene-occluder=""
      data-minimap={view.showMinimap ? '' : undefined}
      style={{
        position: 'absolute',
        zIndex: 24,
        display: 'flex',
      }}
    >
      <TouchButton
        icon="rotate"
        label={t('panelsBView.orbitRotation')}
        caption={t('panelsBView.orbitShort')}
        active={mode === 'orbit'}
        onClick={() => setMode('orbit')}
      />
      <TouchButton
        icon="target"
        label={t('panelsBView.panMode')}
        caption={t('panelsBView.panShort')}
        active={mode === 'pan'}
        onClick={() => setMode('pan')}
      />
      {/* Distinct captions and glyphs: both used to read ZOOM (#423). */}
      <TouchButton
        icon="magnify"
        label={t('panelsBView.zoomIn')}
        caption={t('panelsBView.zoomInShort')}
        onClick={() => handleZoom('+')}
      />
      <TouchButton
        glyph={ZOOM_OUT_GLYPH}
        label={t('panelsBView.zoomOut')}
        caption={t('panelsBView.zoomOutShort')}
        onClick={() => handleZoom('-')}
      />
      <TouchButton
        icon="home"
        label={t('panelsBView.fit')}
        caption={t('panelsBView.fitShort')}
        onClick={onFit}
      />
    </div>
  );
}

// The kit's magnifier carries a plus; zoom out is the same lens with a minus.
const ZOOM_OUT_GLYPH = (
  <>
    <circle cx="11" cy="11" r="6" />
    <path d="M20 20l-4.3 -4.3" />
    <path d="M9 11h4" />
  </>
);

function TouchButton({ icon, glyph, label, caption, active, onClick }: {
  /** A kit icon, or `glyph` for paths the kit lacks. */
  icon?: PlotcraftIconName;
  glyph?: ReactNode;
  label: string;
  caption: string;
  active?: boolean;
  onClick(): void;
}): JSX.Element {
  const color = active ? 'var(--pc-cyan-glow)' : 'var(--pc-paper-soft)';
  const buttonRef = useRef<HTMLButtonElement>(null);
  const captionRef = useRef<HTMLSpanElement>(null);
  // A caption wider than the round button (a longer language, #1044) steps
  // out of sight: the button keeps its size and its icon, and still says its
  // name through aria-label and the tooltip. The captions are short words
  // (`…Short` keys) that fit in every language (#1154).
  useLayoutEffect(() => {
    const check = () => {
      const button = buttonRef.current;
      const shown = captionRef.current;
      if (!button || !shown) return;
      button.removeAttribute('data-caption-hidden');
      if (shown.getBoundingClientRect().width > button.clientWidth) button.setAttribute('data-caption-hidden', '');
    };
    check();
    let live = true;
    void document.fonts?.ready.then(() => {
      if (live) check();
    });
    return () => {
      live = false;
    };
  }, [caption]);
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      className={`pointer-events-auto pc-tile pc-touch-button${active ? ' pc-tile--active' : ''}`}
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 2,
        // On the dark glass tint, as `.pc-glass--dark.pc-tile--active`: a bare
        // cyan wash left the cyan caption at 1.2:1 over the sky (#1145).
        background: active
          ? 'linear-gradient(rgba(127,243,255,0.15), rgba(127,243,255,0.15)), var(--pc-glass-tint-dark)'
          : 'rgba(30, 45, 55, 0.8)',
        backdropFilter: 'blur(8px)',
        border: active ? '1.5px solid var(--pc-cyan-glow)' : '1px solid rgba(255,255,255,0.12)',
        boxShadow: active ? 'var(--pc-halo-cyan-soft)' : '0 2px 8px rgba(0,0,0,0.3)',
      }}
      title={label}
      aria-label={label}
      // Orbit and Pan are a mode pair; zoom and fit are plain actions.
      {...(active === undefined ? {} : { 'aria-pressed': active })}
    >
      {icon ? (
        <Icon name={icon} size={16} style={{ color }} />
      ) : (
        <svg
          viewBox="0 0 24 24"
          width={16}
          height={16}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          style={{ color }}
        >
          {glyph}
        </svg>
      )}
      <span
        ref={captionRef}
        style={{
          fontFamily: 'var(--pc-font-display)',
          fontWeight: 600,
          fontSize: 10,
          letterSpacing: capsTracking(0.02),
          textTransform: 'uppercase',
          color,
          lineHeight: tightLine(1),
        }}
      >
        {caption}
      </span>
    </button>
  );
}
