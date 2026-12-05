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
  extends Pick<UseThreeSceneResult, 'rendererRef' | 'sceneRef' | 'cameraRef' | 'controlsRef' | 'threeModuleRef' | 'invalidate' | 'requestShadowUpdate'> {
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
