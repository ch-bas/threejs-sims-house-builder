'use client';

import { Suspense, lazy, useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { confirmCaptureLeave, useCaptureBusy } from '../hooks/capture-host';
import { useLayoutStore } from '../hooks/use-layout-store';
import { usePhotoAlbum } from '../hooks/use-photo-album';
import { useT } from '../hooks/use-t';
import { clearCozyPhotoMoment, isCozyPhotoMoment } from '../lib/cozy-finished';
import { t as translate } from '../lib/i18n';
import { shotPresetLabel } from '../lib/i18n/names';
import { claimPhotoEscape } from '../lib/photo-mode';
import { SHOT_PRESETS, presetConditions, sceneLabel, shotHour, type ShotConditions, type ShotPreset } from '../lib/photo-presets';
import { CaptureTools } from './capture-tools';
import type { AlbumSaveResult } from '../lib/photo-album';
import type { FileOutcome } from '../lib/share-delivery';
import type { CameraPreset, SunSite } from '../lib/types';

// The album and its store load as photo mode first shows it (#912).
const PhotoAlbum = lazy(() => import('./photo-album').then((module) => ({ default: module.PhotoAlbum })));

export interface PhotoBarProps {
  onTake(): Promise<void>;
  /** Take one into the house's album (#912); absent, the bar has no album. */
  onKeep?: () => Promise<AlbumSaveResult | null>;
  houseId?: string | undefined;
  houseName?: string;
  /** Set a shot preset (#912); absent, the bar has no presets. */
  onShoot?: (conditions: ShotConditions, camera: CameraPreset) => void;
  /** The walk is on: a preset sets the light, not the camera. */
  walking?: boolean;
  onDone(): void;
}

/** What the hint says after a save to the album. */
export function albumSaveMessage(result: AlbumSaveResult | null): string {
  if (!result) return translate('panelsBView.photoTakeFailed');
  switch (result.kind) {
    case 'saved':
      if (result.state !== 'persistent') return translate('panelsBView.keptUntilTabCloses');
      return translate(result.evicted > 0 ? 'panelsBView.keptOldestRemoved' : 'panelsBView.keptInAlbum');
    case 'declined':
      return translate('panelsBView.notKept');
    case 'cancelled':
      return '';
    case 'full':
      return translate('panelsBView.noRoomToKeep');
    case 'failed':
      return translate('panelsBView.keepFailed');
    default:
      return '';
  }
}

/** What the hint says after a photo left the album through Share (#912). */
export function albumShareMessage(outcome: FileOutcome): string {
  switch (outcome) {
    case 'shared':
      return translate('panelsBView.photoShared');
    case 'downloaded':
      // Share asked for the sheet; it failed, so the file came down instead.
      return translate('panelsBView.shareDownloaded');
    case 'cancelled':
      return '';
    default:
      return '';
  }
}

/** How long a save's message stays before "Frame the shot" comes back (ms). */
const MESSAGE_MS = 2500;

/** The panel open above the shutter: the album or the presets, one at a time. */
type Panel = 'album' | 'presets' | null;

// A held Enter takes one photo (or sets one preset), not one per repeat.
const noRepeat = (event: ReactKeyboardEvent) => {
  if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
};

interface ShotPresetsProps {
  id: string;
  chosen: string | null;
  walking: boolean;
  /** The house's true-sun site (#1106): the golden hour reads its sunset. */
  site: SunSite | null;
  onPick(preset: ShotPreset): void;
}

/** W4 shot presets (#912): each a camera preset with its hour and weather. */
function ShotPresets({ id, chosen, walking, site, onPick }: ShotPresetsProps): JSX.Element {
  const t = useT();
  return (
    <div id={id} tabIndex={-1} className="pc-glass pc-glass--dark pc-photo-presets" role="region" aria-label={t('panelsBView.presets')}>
      <div className="pc-photo-presets-grid">
        {SHOT_PRESETS.map((preset) => {
          const scene = sceneLabel(shotHour(preset, site), preset.weather);
          return (
            <button
              key={preset.id}
              type="button"
              className={`pc-tile pc-photo-preset${chosen === preset.id ? ' pc-tile--active' : ''}`}
              aria-pressed={chosen === preset.id}
              aria-label={t('panelsBView.presetAria', { preset: shotPresetLabel(preset.id), scene })}
              onClick={() => onPick(preset)}
              onKeyDown={noRepeat}
            >
              <span className="pc-photo-preset-name">{shotPresetLabel(preset.id)}</span>
              <span className="pc-photo-preset-scene">{scene}</span>
            </button>
          );
        })}
      </div>
      <p className="pc-photo-album-note">
        {t(walking ? 'panelsBView.presetNoteWalking' : 'panelsBView.presetNote')}
      </p>
    </div>
  );
}

/**
 * The shutter of photo mode (#626): the only HUD left on screen, and never
 * in the photo, which is the 3D canvas alone. Focus lands on "Take photo",
 * so Enter takes one; Escape leaves (use-photo-mode), or first closes the
 * open album or presets (#912).
 */
export function PhotoBar({ onTake, onKeep, houseId, houseName = '', onShoot, walking = false, onDone }: PhotoBarProps): JSX.Element {
  const t = useT();
  const takeRef = useRef<HTMLButtonElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);
  // Focus goes back to "Save to album" once it is enabled again: a question
  // asked meanwhile hands focus back to a disabled button, which drops it.
  const [refocusKeep, setRefocusKeep] = useState(false);
  const albumButtonRef = useRef<HTMLButtonElement>(null);
  const presetsButtonRef = useRef<HTMLButtonElement>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<(() => string) | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  // A clip or a 360 under way (#1118, #1120): the rest of the shutter waits, its panel closed.
  const captureBusy = useCaptureBusy();
  useEffect(() => {
    if (captureBusy) setPanel(null);
  }, [captureBusy]);
  // The preset last set in this stay: nothing else changes the hour while the HUD hides.
  const [chosen, setChosen] = useState<string | null>(null);
  // A cosy prompt just finished (#1124): the hint offers the album, and Save to album has focus.
  const [cozyMoment, setCozyMoment] = useState(isCozyPhotoMoment);
  const albumId = useId();
  const presetsId = useId();
  const album = usePhotoAlbum(onKeep ? houseId : undefined);
  const sunSite = useLayoutStore((state) => state.layout.sunSite ?? null);
  const albumOpen = panel === 'album' && onKeep !== undefined;
  const presetsOpen = panel === 'presets' && onShoot !== undefined;
  useEffect(() => {
    (cozyMoment && keepRef.current ? keepRef : takeRef).current?.focus({ preventScroll: true });
    // Focus lands once, as the shutter opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (message === null) return undefined;
    const timer = window.setTimeout(() => setMessage(null), MESSAGE_MS);
    return () => window.clearTimeout(timer);
  }, [message]);
  useEffect(() => {
    if (!refocusKeep || saving) return;
    setRefocusKeep(false);
    const focused = document.activeElement;
    if (!focused || focused === document.body || !focused.isConnected) keepRef.current?.focus({ preventScroll: true });
  }, [refocusKeep, saving]);
  // Orbiting, panning or zooming the scene moves the camera off the
  // preset's: it is no longer that shot, so none shows pressed.
  useEffect(() => {
    if (chosen === null) return undefined;
    const onScene = (event: Event) => event.target instanceof HTMLCanvasElement;
    let pressed = false;
    const down = (event: PointerEvent) => {
      if (onScene(event)) pressed = true;
    };
    const move = (event: PointerEvent) => {
      if (pressed && event.buttons !== 0) setChosen(null);
    };
    const up = () => {
      pressed = false;
    };
    const wheel = (event: WheelEvent) => {
      if (onScene(event)) setChosen(null);
    };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
    window.addEventListener('wheel', wheel, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
      window.removeEventListener('wheel', wheel, true);
    };
  }, [chosen]);
  useEffect(() => {
    if (panel === null) return undefined;
    const opener = panel === 'album' ? albumButtonRef : presetsButtonRef;
    return claimPhotoEscape(() => {
      setPanel(null);
      opener.current?.focus({ preventScroll: true });
    });
  }, [panel]);
  // Done leaves at once, unless a made clip waits to be saved (#1118): then it asks first.
  const leave = () => {
    const may = confirmCaptureLeave();
    if (may === true) onDone();
    else void may.then((yes) => yes && onDone());
  };
  const take = () => {
    if (saving || captureBusy) return;
    setSaving(true);
    setMessage(null);
    setCozyMoment(false);
    clearCozyPhotoMoment();
    void onTake().finally(() => setSaving(false));
  };
  const keep = () => {
    if (saving || captureBusy || !onKeep) return;
    setSaving(true);
    setMessage(null);
    setCozyMoment(false);
    clearCozyPhotoMoment();
    void onKeep()
      .then((result) => setMessage(albumSaveMessage(result) ? () => () => albumSaveMessage(result) : null))
      .finally(() => {
        setSaving(false);
        setRefocusKeep(true);
      });
  };
  const pick = (preset: ShotPreset) => {
    if (!onShoot) return;
    onShoot(presetConditions(preset, sunSite), preset.camera);
    setChosen(preset.id);
    setMessage(() => () => shotPresetLabel(preset.id));
  };
  const toggle = (which: Exclude<Panel, null>) => setPanel((open) => (open === which ? null : which));
  const count = album.photos?.length ?? 0;
  return (
    <div
      className="pc-photo-bar"
      role="group"
      aria-label={t('panelsBView.photoMode')}
      style={{
        position: 'absolute',
        left: '50%',
        bottom: 'calc(16px + env(safe-area-inset-bottom, 0px))',
        transform: 'translateX(-50%)',
        zIndex: 40,
      }}
    >
      {albumOpen && (
        <Suspense fallback={null}>
          <PhotoAlbum
            id={albumId}
            photos={album.photos}
            state={album.state}
            houseName={houseName}
            onShared={(outcome) => setMessage(albumShareMessage(outcome) ? () => () => albumShareMessage(outcome) : null)}
          />
        </Suspense>
      )}
      {presetsOpen && <ShotPresets id={presetsId} chosen={chosen} walking={walking} site={sunSite} onPick={pick} />}
      <div
        className="pc-glass pc-glass--dark pc-photo-bar-row"
        style={{
          padding: 4,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          borderRadius: 999,
          whiteSpace: 'nowrap',
        }}
      >
        <span className="pc-photo-bar-hint" role="status">
          {saving ? t('panelsBView.saving') : message?.() ?? (cozyMoment && onKeep ? t('cozy.photoHint') : t('panelsBView.frameTheShot'))}
        </span>
        {onShoot && (
          <button
            ref={presetsButtonRef}
            type="button"
            className={`pc-tile pc-photo-bar-button pc-photo-bar-presets${presetsOpen ? ' pc-tile--active' : ''}`}
            aria-expanded={presetsOpen}
            {...(presetsOpen ? { 'aria-controls': presetsId } : {})}
            disabled={captureBusy}
            onClick={() => toggle('presets')}
            onKeyDown={noRepeat}
          >
            {t('panelsBView.presets')}
          </button>
        )}
        <button
          ref={takeRef}
          type="button"
          className="pc-tile pc-tile--active pc-photo-bar-button pc-photo-bar-take"
          disabled={saving || captureBusy}
          onClick={take}
          onKeyDown={noRepeat}
        >
          {t('panelsBView.takePhoto')}
        </button>
        {onKeep && (
          <>
            <button
              ref={keepRef}
              type="button"
              className="pc-tile pc-photo-bar-button pc-photo-bar-keep"
              disabled={saving || captureBusy}
              onClick={keep}
              onKeyDown={noRepeat}
            >
              {t('panelsBView.saveToAlbum')}
            </button>
            <button
              ref={albumButtonRef}
              type="button"
              className={`pc-tile pc-photo-bar-button pc-photo-bar-album${albumOpen ? ' pc-tile--active' : ''}`}
              aria-expanded={albumOpen}
              {...(albumOpen ? { 'aria-controls': albumId } : {})}
              aria-label={t('panelsBView.albumAria', { count })}
              disabled={captureBusy}
              onClick={() => toggle('album')}
              onKeyDown={noRepeat}
            >
              {t('panelsBView.albumCount', { count })}
            </button>
          </>
        )}
        <CaptureTools houseId={houseId} houseName={houseName} walking={walking} />
        <button type="button" className="pc-tile pc-photo-bar-button pc-photo-bar-done" onClick={leave}>
          {t('panelsBView.done')}
        </button>
      </div>
    </div>
  );
}
