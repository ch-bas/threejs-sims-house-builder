'use client';

import { usePhotoMode, type PhotoMode, type UsePhotoModeOptions } from './use-photo-mode';
import type { EditorViewStore } from './editor-view-store';
import type { CameraPreset } from '../lib/types';

export interface UseEditorPhotoOptions
  extends Pick<UsePhotoModeOptions, 'available' | 'houseName' | 'houseId' | 'rendererRef' | 'sceneRef' | 'cameraRef' | 'invalidate' | 'walking' | 'onEnter'> {
  /** The hour, weather and clock a shot preset reads and writes (#912). */
  viewStore: EditorViewStore;
  /** A shot preset's camera. */
  applyPreset: (preset: CameraPreset) => void;
}

/**
 * L2 photo (#626): HUD-less capture of the 3D view, kept per house with the
 * scene's hour and weather (#912); shot presets set the hour, the weather
 * and the camera through the view store.
 */
export function useEditorPhoto({ viewStore, applyPreset, ...options }: UseEditorPhotoOptions): PhotoMode {
  return usePhotoMode({
    ...options,
    readConditions: () => {
      const { timeOfDay, weather } = viewStore.getState().view;
      return { hour: timeOfDay, weather };
    },
    // W4 shot presets (#912): an hour, a weather and a camera preset, all view settings.
    shot: {
      read: () => {
        const { view: { timeOfDay, weather }, autoCycleLighting: autoCycle } = viewStore.getState();
        return { hour: timeOfDay, weather, autoCycle };
      },
      write: ({ hour, weather, autoCycle }) => {
        const { setView: setViewSettings, setAutoCycleLighting } = viewStore.getState().actions;
        setAutoCycleLighting(autoCycle);
        setViewSettings((v) => ({ ...v, timeOfDay: hour, weather }));
      },
      frame: (camera) => applyPreset(camera),
    },
  });
}
