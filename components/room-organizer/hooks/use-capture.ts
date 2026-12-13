'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { announce } from '../lib/announce';
import { CLIP_MAX_EDGE, CLIP_MAX_EDGE_PHONE, clipFileName, clipFps, clipSeconds, clipSteps, orbitPoseAt, pathPoseAt, pickClipMimeType, recordingSize, routeLength, stepFraction, timeLapseHourAt, type ClipKind } from '../lib/clip-plan';
import { panoramaStand, roomRoute } from '../lib/clip-route';
import { answerConfirm, askConfirm, newestConfirmId } from '../lib/confirm-dialog';
import { t } from '../lib/i18n';
import { sentences } from '../lib/message-lists';
import { panoramaFileName, panoramaXmp, withXmp } from '../lib/panorama-xmp';
import { downloadBlob } from '../lib/plan-export/download';
import { floorElevation, storeyHeight } from '../lib/storeys';
import { eyeOffsetForStorey } from '../lib/walk-world';
import { drawsForPhone } from '../three/texture-settings';
import { captureHost, setCaptureBusy, type CaptureHost } from './capture-host';
import { holdSharpCapture, sharpPeopleReady } from './sharp-capture';
import { settleCameraMove } from './use-camera-presets';
import type { CameraPose } from '../lib/camera-tween';
import type { AlbumSaveResult } from '../lib/photo-album';
import type { ViewSettings, Weather } from '../lib/types';

/** Bits per second of a clip: plenty for 1080p, less on a phone's 720p. */
const CLIP_BITRATE = 8_000_000;
const CLIP_BITRATE_PHONE = 4_000_000;

export type CaptureState =
  | { kind: 'idle' }
  | { kind: 'recording'; clip: ClipKind; progress: number }
  /** A clip is made and waits to be saved or shared; `short` when it stopped early (the device fell behind). */
  | { kind: 'clip'; file: File; short: boolean }
  | { kind: 'panorama'; progress: number };

/** What a capture says when it ends: a key and its outcome, read in the language shown then. */
export type CaptureMessage = () => string;

/** Why a clip stopped before its end: the player, the canvas changing size, or the GPU context lost. */
type StopReason = 'cancel' | 'resized' | 'lost';

/** The scene's view settings a capture changes, and puts back. */
interface SavedView {
  hour: number;
  weather: Weather;
  autoCycle: boolean;
  wallDisplay: ViewSettings['wallDisplay'];
}

function readView(host: CaptureHost): SavedView {
  const { view, autoCycleLighting } = host.viewStore.getState();
  return { hour: view.timeOfDay, weather: view.weather, autoCycle: autoCycleLighting, wallDisplay: view.wallDisplay };
}

function writeView(host: CaptureHost, saved: Partial<SavedView>): void {
  const { setView, setAutoCycleLighting } = host.viewStore.getState().actions;
  if (saved.autoCycle !== undefined) setAutoCycleLighting(saved.autoCycle);
  setView((view) => {
    const next = {
      ...view,
      ...(saved.hour !== undefined ? { timeOfDay: saved.hour } : {}),
      ...(saved.weather !== undefined ? { weather: saved.weather } : {}),
      ...(saved.wallDisplay !== undefined ? { wallDisplay: saved.wallDisplay } : {}),
    };
    return next.timeOfDay === view.timeOfDay && next.weather === view.weather && next.wallDisplay === view.wallDisplay ? view : next;
  });
}

/** The eye height of the active storey's walk (world y). */
function storeyEyeY(host: CaptureHost): number {
  const { floors } = host.layout;
  const index = Math.min(Math.max(0, host.activeFloorIndex), floors.length - 1);
  return floorElevation(floors, index) + eyeOffsetForStorey(storeyHeight(floors[index]));
}

/** A macrotask after `ms`: React applies a view change and the scene effects run. */
function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Whether the walk clip has a route on the active storey: rooms to walk through. */
export function walkRouteAvailable(): boolean {
  const host = captureHost();
  return host !== null && roomRoute(host.layout, host.activeFloorIndex) !== null;
}

export interface Capture {
  state: CaptureState;
  /** The last capture's outcome, shown for a moment. */
  message: CaptureMessage | null;
  record(kind: ClipKind): void;
  /** Stop the clip under way (nothing is kept) or the 360° under way. */
  cancel(): void;
  /** Put the made clip away without saving it (the panel asks first). */
  discard(): void;
  /** Draw a 360° from the eye point, keep it in the album and download it. */
  panorama(): void;
  clearMessage(): void;
}

/**
 * Video clips (#1118) and 360° panoramas (#1120) from photo mode. Both
 * change only view settings (hour, weather, the clock, the walls) and the
 * camera, never the house, and put every one back as they end, or as
 * photo mode ends under them (the unmount puts them back at once, before
 * photo mode puts back its own presets). While one runs the rest of the
 * shutter waits (`setCaptureBusy`), and a clip holds the editor's own
 * frame loop: it draws every frame itself.
 */
export function useCapture(houseId: string | undefined, houseName: string): Capture {
  const [state, setState] = useState<CaptureState>({ kind: 'idle' });
  const [message, setMessage] = useState<CaptureMessage | null>(null);
  const busy = useRef(false);
  const stopReason = useRef<StopReason | null>(null);
  // Puts the scene back: once, whichever comes first, the end or the unmount.
  const restore = useRef<(() => void) | null>(null);
  const withdraw = useRef<(() => void) | null>(null);
  const mounted = useRef(true);
  const name = useRef(houseName);
  name.current = houseName;

  useEffect(() => {
    // Again after a remount (StrictMode runs the cleanup once in development).
    mounted.current = true;
    return () => {
      mounted.current = false;
      stopReason.current ??= 'cancel';
      withdraw.current?.();
      restore.current?.();
      if (busy.current) setCaptureBusy(false);
    };
  }, []);

  const update = (next: CaptureState) => {
    if (mounted.current) setState(next);
  };
  const say = (next: CaptureMessage | null) => {
    if (mounted.current) setMessage(() => next);
  };
  const begin = (): boolean => {
    if (busy.current) return false;
    busy.current = true;
    stopReason.current = null;
    setCaptureBusy(true);
    return true;
  };
  const end = () => {
    busy.current = false;
    setCaptureBusy(false);
  };

  const record = useCallback((kind: ClipKind) => {
    const host = captureHost();
    if (busy.current || !host || host.walking) return;
    const renderer = host.rendererRef.current;
    const scene = host.sceneRef.current;
    const camera = host.cameraRef.current;
    const controls = host.controlsRef.current;
    if (!renderer || !scene || !camera || !controls) return;
    const canvas = renderer.domElement;
    const mimeType =
      typeof MediaRecorder !== 'undefined' && typeof canvas.captureStream === 'function'
        ? pickClipMimeType((type) => MediaRecorder.isTypeSupported(type))
        : null;
    if (!mimeType) {
      say(() => t('capture.noRecording'));
      return;
    }
    const route = kind === 'path' ? roomRoute(host.layout, host.activeFloorIndex) : null;
    if (kind === 'path' && !route) {
      say(() => t('capture.noRoute'));
      return;
    }
    const phone = drawsForPhone();
    const cssWidth = canvas.clientWidth;
    const cssHeight = canvas.clientHeight;
    const size = recordingSize(cssWidth, cssHeight, renderer.getPixelRatio(), phone ? CLIP_MAX_EDGE_PHONE : CLIP_MAX_EDGE);
    if (!size || !begin()) return;
    say(null);
    update({ kind: 'recording', clip: kind, progress: 0 });
    announce(t('capture.recordingStarted'));

    // What the clip changes, noted to put back.
    settleCameraMove(controls);
    const savedView = readView(host);
    const savedPose: CameraPose = {
      position: [camera.position.x, camera.position.y, camera.position.z],
      target: [controls.target.x, controls.target.y, controls.target.z],
    };
    const savedControls = {
      enabled: controls.enabled,
      enableDamping: controls.enableDamping,
      minDistance: controls.minDistance,
      maxDistance: controls.maxDistance,
      minPolarAngle: controls.minPolarAngle,
      maxPolarAngle: controls.maxPolarAngle,
    };
    const fitCanvas = () => {
      if (canvas.width === size.width && canvas.height === size.height) return;
      renderer.setPixelRatio(1);
      renderer.setSize(size.width, size.height, false);
    };
    const put = (pose: CameraPose) => {
      camera.position.set(...pose.position);
      controls.target.set(...pose.target);
      // Lands the pose (the orbit limits are off for the clip) and fits the near plane.
      controls.update();
    };
    const onLost = () => {
      stopReason.current ??= 'lost';
    };
    canvas.addEventListener('webglcontextlost', onLost);
    // The clip draws every frame itself; the loop's would be the same one twice.
    const releaseFrames = host.holdFrames();
    restore.current = () => {
      restore.current = null;
      canvas.removeEventListener('webglcontextlost', onLost);
      controls.enabled = savedControls.enabled;
      controls.enableDamping = savedControls.enableDamping;
      controls.minDistance = savedControls.minDistance;
      controls.maxDistance = savedControls.maxDistance;
      controls.minPolarAngle = savedControls.minPolarAngle;
      controls.maxPolarAngle = savedControls.maxPolarAngle;
      put(savedPose);
      // The canvas's own size at the quality tier's pixel ratio now, as a resize sets it.
      host.refitCanvas();
      writeView(host, savedView);
      releaseFrames();
      host.invalidate();
    };

    // The clip owns the camera: no input, no glide, no limits.
    controls.enabled = false;
    controls.enableDamping = false;
    controls.minDistance = 0;
    controls.maxDistance = Number.POSITIVE_INFINITY;
    controls.minPolarAngle = 0;
    controls.maxPolarAngle = Math.PI;
    writeView(host, { autoCycle: false, ...(kind === 'path' ? { wallDisplay: 'up' as const } : {}) });

    const fps = clipFps(phone);
    const seconds = clipSeconds(kind, route ? routeLength(route) : 0);
    const steps = clipSteps(seconds, fps);
    const eyeY = storeyEyeY(host);
    // One task: pose, let React apply the hour (and its scene effects) now, draw.
    const frame = (index: number): boolean => {
      if (stopReason.current) return false;
      if (canvas.clientWidth !== cssWidth || canvas.clientHeight !== cssHeight) {
        stopReason.current = 'resized';
        return false;
      }
      const at = stepFraction(index, steps);
      if (kind === 'orbit') put(orbitPoseAt(savedPose, at));
      else if (kind === 'path' && route) put(pathPoseAt(route, eyeY, at));
      else flushSync(() => writeView(host, { hour: timeLapseHourAt(at) }));
      fitCanvas();
      renderer.render(scene, camera);
      return true;
    };

    void (async () => {
      let letGoSharp = () => {};
      let file: File | null = null;
      let short = false;
      let failed = false;
      try {
        const { recordClip } = await import('../three/clip-recorder');
        // The sharp people the clip starts with stay as they are to its end (#1208).
        letGoSharp = holdSharpCapture({ kind: 'clip' });
        // The walk's walls and the stopped clock reach the scene first.
        await wait(0);
        if (stopReason.current) return;
        fitCanvas();
        const result = await recordClip({
          canvas,
          steps,
          fps,
          mimeType,
          videoBitsPerSecond: phone ? CLIP_BITRATE_PHONE : CLIP_BITRATE,
          frame,
          stopped: () => stopReason.current !== null,
          onProgress: (progress) => update({ kind: 'recording', clip: kind, progress }),
        });
        if (result) {
          file = new File([result.blob], clipFileName(name.current, result.mimeType), { type: result.blob.type });
          short = result.steps < steps;
        } else failed = stopReason.current === null;
      } catch {
        failed = stopReason.current === null;
      } finally {
        letGoSharp();
        restore.current?.();
        end();
        if (file) {
          update({ kind: 'clip', file, short });
          announce(short ? sentences([t('capture.clipReady'), t('capture.clipShort')]) : t('capture.clipReady'));
        } else {
          update({ kind: 'idle' });
          const reason = stopReason.current;
          const outcome: CaptureMessage | null =
            reason === 'resized' ? () => t('capture.clipResized')
            : reason === 'lost' ? () => t('capture.clipLost')
            : failed ? () => t('capture.clipFailed')
            : null;
          say(outcome);
          if (outcome) announce(outcome());
        }
      }
    })();
    // The refs are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cancel = useCallback(() => {
    stopReason.current ??= 'cancel';
  }, []);

  const discard = useCallback(() => {
    if (!busy.current) update({ kind: 'idle' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const panorama = useCallback(() => {
    const host = captureHost();
    if (busy.current || !host) return;
    const renderer = host.rendererRef.current;
    const scene = host.sceneRef.current;
    const camera = host.cameraRef.current;
    const controls = host.controlsRef.current;
    const THREE = host.threeModuleRef.current;
    if (!renderer || !scene || !camera || !controls || !THREE || !begin()) return;
    say(null);
    update({ kind: 'panorama', progress: 0 });
    announce(t('capture.panoramaStarted'));
    settleCameraMove(controls);
    const walking = host.walking;
    // The walker's own eyes; from the orbit, the most open spot of the room
    // nearest the orbit's centre, at walk height, facing its longest view.
    let eye = { x: camera.position.x, y: camera.position.y, z: camera.position.z };
    const direction = camera.getWorldDirection(new THREE.Vector3());
    let heading = { x: direction.x, z: direction.z };
    if (!walking) {
      const stand = panoramaStand(host.layout, host.activeFloorIndex, controls.target.x, controls.target.z);
      eye = { x: stand?.x ?? controls.target.x, y: storeyEyeY(host), z: stand?.z ?? controls.target.z };
      if (stand) heading = stand.heading;
    }
    const savedView = readView(host);
    const { hour, weather } = savedView;
    const takenAt = Date.now();
    restore.current = () => {
      restore.current = null;
      writeView(host, { wallDisplay: savedView.wallDisplay });
      host.invalidate();
    };
    // Standing in the room: its walls whole, as the walk shows them.
    if (!walking) writeView(host, { wallDisplay: 'up' });

    void (async () => {
      let letGoSharp = () => {};
      let outcome: CaptureMessage | null = null;
      try {
        const [{ renderPanorama }, album] = await Promise.all([import('../three/panorama'), import('../lib/photo-album')]);
        // The walls the effect rebuilt, before the first face.
        await wait(walking ? 0 : 50);
        if (stopReason.current) return;
        // Sharp people all around the panorama's eye, not only where the camera looks (#1208).
        letGoSharp = holdSharpCapture({ kind: 'panorama', eye });
        await sharpPeopleReady();
        if (stopReason.current) return;
        const shot = await renderPanorama({
          THREE,
          renderer,
          scene,
          eye,
          heading,
          near: Math.min(camera.near, 0.05),
          far: camera.far,
          phone: drawsForPhone(),
          repaint: host.invalidate,
          onProgress: (progress) => update({ kind: 'panorama', progress }),
          stopped: () => stopReason.current !== null,
        });
        restore.current?.();
        if (shot.kind === 'lost') outcome = () => t('capture.panoramaLost');
        else if (shot.kind === 'failed') outcome = () => t('capture.panoramaFailed');
        if (shot.kind !== 'done') return;
        downloadBlob(panoramaFileName(name.current), shot.blob);
        let kept: AlbumSaveResult | null = null;
        if (houseId) {
          const copy = await album.encodeForAlbum(shot.blob);
          if (copy.imageType === 'image/jpeg') {
            // The album's smaller copy is a 360 too.
            const fit = album.fitEdge(shot.width, shot.height, album.ALBUM_MAX_EDGE);
            const tagged = withXmp(new Uint8Array(copy.image), panoramaXmp(fit.width, fit.height));
            if (tagged) copy.image = tagged.buffer;
          }
          if (stopReason.current) return;
          const ask = (count: number): Promise<boolean> => {
            const answer = askConfirm({
              title: t('notices.albumFullTitle', { cap: album.ALBUM_CAP }),
              body: sentences([t('notices.albumFullBody', { count }), t('notices.albumFullKeepsFirst')]),
              confirmLabel: t('notices.albumFullConfirm'),
              danger: true,
            });
            const id = newestConfirmId();
            withdraw.current = id === null ? null : () => answerConfirm(id, false);
            return answer.finally(() => {
              withdraw.current = null;
            });
          };
          kept = await album.keepInAlbum({ id: album.newPhotoId(takenAt), houseId, takenAt, hour, weather, ...copy }, ask, {
            stopped: () => stopReason.current !== null,
          });
        }
        outcome = kept?.kind === 'saved' ? () => t('capture.panoramaSaved') : () => t('capture.panoramaDownloaded');
      } catch {
        if (!stopReason.current) outcome = () => t('capture.panoramaFailed');
      } finally {
        letGoSharp();
        restore.current?.();
        end();
        update({ kind: 'idle' });
        if (outcome) {
          say(outcome);
          announce(outcome());
        }
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [houseId]);

  const clearMessage = useCallback(() => say(null), []);

  return { state, message, record, cancel, discard, panorama, clearMessage };
}
