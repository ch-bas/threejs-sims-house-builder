'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CLIP_MAX_EDGE, CLIP_MAX_EDGE_PHONE, clipFileName, clipFps, clipSeconds, clipSteps, orbitPoseAt, pathPoseAt, pickClipMimeType, recordingSize, routeLength, stepFraction, timeLapseHourAt, type ClipKind } from '../lib/clip-plan';
import { roomRoute } from '../lib/clip-route';
import { t } from '../lib/i18n';
import { floorElevation, storeyHeight } from '../lib/storeys';
import { eyeOffsetForStorey } from '../lib/walk-world';
import { drawsForPhone } from '../three/texture-settings';
import { captureHost, type CaptureHost } from './capture-host';
import { settleCameraMove } from './use-camera-presets';
import type { CameraPose } from '../lib/camera-tween';
import type { ViewSettings, Weather } from '../lib/types';
import type { ClipRecording } from '../three/clip-recorder';

/** Bits per second of a clip: plenty for 1080p, less on a phone's 720p. */
const CLIP_BITRATE = 8_000_000;
const CLIP_BITRATE_PHONE = 4_000_000;

export type CaptureState =
  | { kind: 'idle' }
  | { kind: 'recording'; clip: ClipKind; progress: number }
  /** A clip is made and waits to be saved or shared. */
  | { kind: 'clip'; file: File };

/** What a capture says when it ends: a key and its outcome, read in the language shown then. */
export type CaptureMessage = () => string;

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
  /** Stop the clip under way: nothing is kept. */
  cancel(): void;
  /** Put the made clip away without saving it. */
  discard(): void;
  clearMessage(): void;
}

/**
 * Video clips (#1118) from photo mode. A clip changes only view settings (hour, weather, the clock, the walls) and the
 * camera, never the house, and put every one back as they end, or as
 * photo mode ends under them (the unmount puts them back at once, before
 * photo mode puts back its own presets).
 */
export function useCapture(houseName: string): Capture {
  const [state, setState] = useState<CaptureState>({ kind: 'idle' });
  const [message, setMessage] = useState<CaptureMessage | null>(null);
  const busy = useRef(false);
  const recording = useRef<ClipRecording | null>(null);
  const stopped = useRef(false);
  // Puts the scene back: once, whichever comes first, the end or the unmount.
  const restore = useRef<(() => void) | null>(null);
  const mounted = useRef(true);
  const name = useRef(houseName);
  name.current = houseName;

  useEffect(() => {
    // Again after a remount (StrictMode runs the cleanup once in development).
    mounted.current = true;
    return () => {
      mounted.current = false;
      stopped.current = true;
      recording.current?.cancel();
      restore.current?.();
    };
  }, []);

  const update = (next: CaptureState) => {
    if (mounted.current) setState(next);
  };
  const say = (next: CaptureMessage | null) => {
    if (mounted.current) setMessage(() => next);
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
    const size = recordingSize(canvas.clientWidth, canvas.clientHeight, renderer.getPixelRatio(), phone ? CLIP_MAX_EDGE_PHONE : CLIP_MAX_EDGE);
    if (!size) return;
    busy.current = true;
    stopped.current = false;
    say(null);
    update({ kind: 'recording', clip: kind, progress: 0 });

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
    const savedRatio = renderer.getPixelRatio();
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
    restore.current = () => {
      restore.current = null;
      controls.enabled = savedControls.enabled;
      controls.enableDamping = savedControls.enableDamping;
      controls.minDistance = savedControls.minDistance;
      controls.maxDistance = savedControls.maxDistance;
      controls.minPolarAngle = savedControls.minPolarAngle;
      controls.maxPolarAngle = savedControls.maxPolarAngle;
      put(savedPose);
      renderer.setPixelRatio(savedRatio);
      renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
      writeView(host, savedView);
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
    const pose = (index: number) => {
      const at = stepFraction(index, steps);
      if (kind === 'orbit') put(orbitPoseAt(savedPose, at));
      else if (kind === 'path' && route) put(pathPoseAt(route, eyeY, at));
      else writeView(host, { hour: timeLapseHourAt(at) });
    };

    void (async () => {
      let file: File | null = null;
      let failed = false;
      try {
        const { recordClip } = await import('../three/clip-recorder');
        if (stopped.current) return;
        fitCanvas();
        // The walk's walls and the stopped clock reach the scene first.
        await wait(0);
        const clip = recordClip({
          canvas,
          steps,
          fps,
          mimeType,
          videoBitsPerSecond: phone ? CLIP_BITRATE_PHONE : CLIP_BITRATE,
          pose,
          draw: () => {
            fitCanvas();
            renderer.render(scene, camera);
          },
          onProgress: (progress) => update({ kind: 'recording', clip: kind, progress }),
        });
        recording.current = clip;
        const result = await clip.done;
        if (result) file = new File([result.blob], clipFileName(name.current, result.mimeType), { type: result.blob.type });
        else failed = !stopped.current;
      } catch {
        failed = !stopped.current;
      } finally {
        recording.current = null;
        restore.current?.();
        busy.current = false;
        if (file) update({ kind: 'clip', file });
        else update({ kind: 'idle' });
        if (failed) say(() => t('capture.clipFailed'));
      }
    })();
    // The refs are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cancel = useCallback(() => {
    stopped.current = true;
    recording.current?.cancel();
  }, []);

  const discard = useCallback(() => {
    if (!busy.current) update({ kind: 'idle' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clearMessage = useCallback(() => say(null), []);

  return { state, message, record, cancel, discard, clearMessage };
}
