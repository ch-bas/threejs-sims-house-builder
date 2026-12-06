'use client';

import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import type { EditorViewStore } from './editor-view-store';
import type { UseThreeSceneResult } from './use-three-scene';
import type { RoomLayout } from '../lib/types';

/**
 * What the shutter's clip and 360° buttons (#1118, #1120) reach in the
 * editor: the scene's refs, the view store (hour, weather, clock, walls)
 * and the house. The editor hands it over with `useCaptureHost`; the
 * buttons read it as they act, so the shutter needs no new props.
 */
export interface CaptureHost
  extends Pick<
    UseThreeSceneResult,
    'rendererRef' | 'sceneRef' | 'cameraRef' | 'controlsRef' | 'threeModuleRef' | 'invalidate' | 'requestShadowUpdate' | 'holdFrames' | 'refitCanvas'
  > {
  viewStore: EditorViewStore;
  layout: RoomLayout;
  activeFloorIndex: number;
  /** The first-person walk is on: the walker owns the camera. */
  walking: boolean;
}

let host: CaptureHost | null = null;
const listeners = new Set<() => void>();

function publish(next: CaptureHost | null): void {
  const changed = (host === null) !== (next === null);
  host = next;
  if (changed) for (const listener of listeners) listener();
}

/** The editor's host now, or null outside an editor. Read it as you act: it follows every render. */
export function captureHost(): CaptureHost | null {
  return host;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Whether an editor has handed its host over (the buttons show only then). */
export function useCaptureHostReady(): boolean {
  return useSyncExternalStore(subscribe, () => host !== null, () => false);
}

/** Hand the editor's scene and view over to the shutter's capture buttons (one editor at a time). */
export function useCaptureHost(next: CaptureHost): void {
  const latest = useRef(next);
  latest.current = next;
  useLayoutEffect(() => {
    publish(latest.current);
  });
  useLayoutEffect(
    () => () => {
      if (host === latest.current) publish(null);
    },
    []
  );
}

// ── busy: a clip or a 360 under way ────────────────────────────────────
// The rest of the shutter (Presets, Take photo, Save to album, Album) waits
// meanwhile: a photo resizes the canvas under the recording, a preset moves
// the camera and the hour it poses.

let busy = false;
const busyListeners = new Set<() => void>();

export function setCaptureBusy(next: boolean): void {
  if (busy === next) return;
  busy = next;
  for (const listener of busyListeners) listener();
}

function subscribeBusy(listener: () => void): () => void {
  busyListeners.add(listener);
  return () => {
    busyListeners.delete(listener);
  };
}

/** True while a clip records or a 360 draws. */
export function useCaptureBusy(): boolean {
  return useSyncExternalStore(subscribeBusy, () => busy, () => false);
}

// ── leaving with a clip in hand ────────────────────────────────────────

/** True at once when nothing waits; else the player's answer. */
type LeaveGuard = () => true | Promise<boolean>;
let leaveGuard: LeaveGuard | null = null;

/** The clip panel's question before a made clip is lost; returns the release. */
export function guardCaptureLeave(guard: LeaveGuard): () => void {
  leaveGuard = guard;
  return () => {
    if (leaveGuard === guard) leaveGuard = null;
  };
}

/** Whether the shutter may close: true (at once) unless a made clip is waiting and the player keeps it. */
export function confirmCaptureLeave(): true | Promise<boolean> {
  return leaveGuard ? leaveGuard() : true;
}
