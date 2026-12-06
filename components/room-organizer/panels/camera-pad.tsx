'use client';

import { useEffect, useState, type MutableRefObject } from 'react';
import { useT } from '../hooks/use-t';
import { nextZoomStep, zoomSliderDistance, zoomSliderValue } from '../lib/camera-zoom';
import { Icon, type PlotcraftIconName } from '../plotcraft/icon';
import { capsTracking, smallText, tightLine } from '../plotcraft/type-floor';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export interface CameraPadProps {
  onOrbit(direction: 'left' | 'right' | 'up' | 'down'): void;
  onZoom(direction: '+' | '-'): void;
  onFit(): void;
  /** Read-only: the slider shows the real orbit distance (#167). */
  controlsRef: MutableRefObject<OrbitControls | null>;
}

/** Max steps one slider move may take, so a jump end to end stays bounded. */
const MAX_SLIDER_STEPS = 40;

function orbitDistance(controls: OrbitControls | null): number | null {
  return controls ? controls.object.position.distanceTo(controls.target) : null;
}

/**
 * Compass dial: NSEW arrows ring a TILT centre, with a Fit-room
 * chip and a horizontal zoom slider below. The whole panel is a touch more
 * transparent than the main HUD glass — the camera pad is "part of the
 * world, not the HUD" per the design system.
 */
export function CameraPad(props: CameraPadProps): JSX.Element {
  const t = useT();
  const { controlsRef } = props;
  // Derived from the camera, not a local proxy: wheel/pinch zoom, the +/−
  // buttons, Fit and presets all move the thumb, and it can't saturate while
  // the camera keeps zooming (#167). OrbitControls fires 'change' for every
  // camera move, including the ones above.
  const [zoomPos, setZoomPos] = useState(() => zoomSliderValue(orbitDistance(controlsRef.current) ?? 0));
  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return undefined;
    const sync = () => setZoomPos(zoomSliderValue(orbitDistance(controls) ?? 0));
    sync();
    controls.addEventListener('change', sync);
    return () => controls.removeEventListener('change', sync);
  }, [controlsRef]);

  const zoom = (direction: '+' | '-') => {
    props.onZoom(direction);
    const distance = orbitDistance(controlsRef.current);
    if (distance !== null) setZoomPos(zoomSliderValue(distance));
  };

  const zoomTo = (value: number) => {
    const target = zoomSliderDistance(value);
    let stepped = 0;
    for (; stepped < MAX_SLIDER_STEPS; stepped += 1) {
      const distance = orbitDistance(controlsRef.current);
      const step = distance === null ? null : nextZoomStep(distance, target);
      if (!step) break;
      props.onZoom(step);
    }
    // A keyboard nudge (±1) is smaller than one zoom step and would snap
    // back with nothing done: take one step its way instead.
    if (stepped === 0 && value !== zoomPos) props.onZoom(value > zoomPos ? '+' : '-');
    const distance = orbitDistance(controlsRef.current);
    setZoomPos(distance === null ? value : zoomSliderValue(distance));
  };

  return (
    <div
      className="pointer-events-auto pc-camera-pad"
      data-scene-occluder=""
      style={{
        background: 'var(--pc-glass-tint)',
        backdropFilter: 'var(--pc-glass-blur)',
        WebkitBackdropFilter: 'var(--pc-glass-blur)',
        border: '1px solid rgba(255, 255, 255, 0.30)',
        borderRadius: 'var(--pc-r-lg)',
        boxShadow: 'var(--pc-shadow-glass)',
        padding: 10,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        width: 188,
      }}
    >
      <div
        className="pc-hud-header"
        style={{ fontSize: smallText(9), opacity: 0.9, paddingLeft: 2 }}
      >
        {t('aTools.camera')}
      </div>

      {/* Compass dial */}
      <div
        style={{
          position: 'relative',
          width: 160,
          height: 160,
          alignSelf: 'center',
          // Outer ring with a subtle cyan rim.
          borderRadius: '50%',
          background:
            'radial-gradient(circle at 50% 45%, rgba(127,243,255,0.10) 0%, rgba(0,0,0,0.18) 65%, rgba(0,0,0,0.32) 100%)',
          border: '1px solid rgba(255,255,255,0.22)',
          boxShadow:
            'inset 0 2px 8px rgba(0,0,0,0.35), inset 0 -1px 0 rgba(255,255,255,0.08)',
        }}
      >
        {/* Inner ring (decorative) */}
        <div
          aria-hidden
          style={{
            position: 'absolute',
            inset: 14,
            borderRadius: '50%',
            border: '1px dashed rgba(255,255,255,0.15)',
          }}
        />

        {/* Cardinal arrows + labels */}
        <CompassButton
          dir={t('aTools.compassN')}
          label={t('aTools.tiltUp')}
          icon="arrowU"
          style={{ top: 4, left: '50%', transform: 'translateX(-50%)' }}
          onClick={() => props.onOrbit('up')}
        />
        <CompassButton
          dir={t('aTools.compassS')}
          label={t('aTools.tiltDown')}
          icon="arrowD"
          style={{ bottom: 4, left: '50%', transform: 'translateX(-50%)' }}
          onClick={() => props.onOrbit('down')}
        />
        <CompassButton
          dir={t('aTools.compassW')}
          label={t('aTools.orbitLeft')}
          icon="arrowL"
          style={{ left: 4, top: '50%', transform: 'translateY(-50%)' }}
          onClick={() => props.onOrbit('left')}
        />
        <CompassButton
          dir={t('aTools.compassE')}
          label={t('aTools.orbitRight')}
          icon="arrowR"
          style={{ right: 4, top: '50%', transform: 'translateY(-50%)' }}
          onClick={() => props.onOrbit('right')}
        />

        {/* Centre — TILT label + Fit chip */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
            pointerEvents: 'none',
          }}
        >
          <span
            className="pc-hud-header"
            style={{
              fontSize: 11,
              letterSpacing: capsTracking(0.16),
              color: 'var(--pc-paper-soft)',
              textShadow: '0 1px 0 rgba(0,0,0,0.25)',
            }}
          >
            {t('aTools.tilt')}
          </span>
          <button
            type="button"
            onClick={props.onFit}
            title={t('aTools.fitRoom')}
            aria-label={t('aTools.fitRoom')}
            className="pc-tile pc-camera-fit"
            style={{
              pointerEvents: 'auto',
              width: 36,
              height: 36,
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'rgba(127, 243, 255, 0.14)',
              border: '1px solid var(--pc-cyan-glow)',
              color: 'var(--pc-cyan-glow)',
              boxShadow: 'var(--pc-halo-cyan-soft)',
            }}
          >
            <Icon name="target" size={16} />
          </button>
        </div>
      </div>

      {/* Zoom row */}
      <div
        className="pc-camera-zoom"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          background: 'rgba(0, 0, 0, 0.20)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: 12,
          padding: '4px 6px',
          boxShadow: 'inset 0 2px 4px rgba(0, 0, 0, 0.30)',
        }}
      >
        <button
          type="button"
          onClick={() => zoom('-')}
          title={t('aTools.zoomOut')}
          aria-label={t('aTools.zoomOut')}
          className="pc-tile"
          style={{
            flexShrink: 0,
            width: 24,
            height: 24,
            borderRadius: 6,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: 'var(--pc-font-display)',
            fontWeight: 800,
            fontSize: 14,
          }}
        >
          –
        </button>
        <input
          type="range"
          min={0}
          max={100}
          value={zoomPos}
          onChange={(event) => zoomTo(parseInt(event.target.value, 10))}
          aria-label={t('aTools.zoom')}
          style={{
            flex: 1,
            minWidth: 0,
            accentColor: 'var(--pc-cyan-glow)',
            height: 18,
          }}
        />
        <button
          type="button"
          onClick={() => zoom('+')}
          title={t('aTools.zoomIn')}
          aria-label={t('aTools.zoomIn')}
          className="pc-tile"
          style={{
            flexShrink: 0,
            width: 24,
            height: 24,
            borderRadius: 6,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: 'var(--pc-font-display)',
            fontWeight: 800,
            fontSize: 14,
          }}
        >
          +
        </button>
      </div>
    </div>
  );
}

interface CompassButtonProps {
  /** The compass letter, in the language shown. */
  dir: string;
  icon: PlotcraftIconName;
  label: string;
  style: React.CSSProperties;
  onClick(): void;
}

function CompassButton({ dir, icon, label, style, onClick }: CompassButtonProps): JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className="pc-tile"
      style={{
        position: 'absolute',
        width: 36,
        height: 36,
        borderRadius: '50%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 0,
        padding: 0,
        ...style,
      }}
    >
      <Icon name={icon} size={14} />
      <span
        style={{
          fontFamily: 'var(--pc-font-display)',
          fontWeight: 800,
          fontSize: smallText(8),
          letterSpacing: capsTracking(0.12),
          color: 'var(--pc-paper-soft)',
          lineHeight: tightLine(1),
          marginTop: 1,
        }}
      >
        {dir}
      </span>
    </button>
  );
}
