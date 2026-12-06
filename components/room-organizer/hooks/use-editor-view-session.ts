'use client';

import { useCallback, useState } from 'react';
import { useStore } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import { cueHaptic } from '../lib/haptics';
import { playSound, type SoundCue } from '../lib/sounds';
import { isTourSession } from '../lib/tour-session';
import { createEditorViewStore, loadLengthUnit, viewExceptTime, type EditorViewActions, type EditorViewStore } from './editor-view-store';
import type { ViewSettings } from '../lib/types';

export const INITIAL_VIEW_SETTINGS: ViewSettings = {
  view2D: false,
  showMeasurements: true,
  showWiFiSignals: true,
  snapToGrid: false,
  snapToWall: false,
  snapToItems: false,
  showMinimap: false,
  floorPlan3DEffect: false,
  timeOfDay: 12,
  weather: 'clear',
  walkthroughMode: false,
  showOutdoor: true,
  showAllFloors: false,
  wallDisplay: 'cutaway',
  measurementMode: false,
  soundsEnabled: false,
  ambienceEnabled: false,
  hapticsEnabled: true,
  drawWallMode: false,
  drawZoneMode: false,
  showHeatmap: false,
  showFloorBelow: false,
  showItemLabels: false,
  showNpcs: false,
  showCameraVision: true,
  showElectrical: false,
};

export interface EditorViewSession {
  viewStore: EditorViewStore;
  setView: EditorViewActions['setView'];
  toggle: EditorViewActions['toggle'];
  /** Every view field but the time of day. */
  view: Omit<ViewSettings, 'timeOfDay'>;
  /** The walk runs only in the 3D view. */
  walkthroughActive: boolean;
  /** EXPLORE: nothing edits the house (#699). */
  exploring: boolean;
  /** DESIGN: a press on a wall can drag it (#718). */
  designing: boolean;
  /** The one call site per event: the sound, and on a touch device the buzz (#687). */
  playCue: (cue: SoundCue) => void;
}

/**
 * The editor's view session: a per-editor view store (#3) and what the
 * orchestrator derives from it. It reads every view field but the time of
 * day, so an auto-cycle tick re-renders only what shows the hour, not the
 * whole tree (#148). A shared link opens as a tour (#722), in EXPLORE from
 * the first render.
 */
export function useEditorViewSession(): EditorViewSession {
  const [viewStore] = useState(() => {
    const store = createEditorViewStore(INITIAL_VIEW_SETTINGS, { lengthUnit: loadLengthUnit() });
    // A shared link opens as a tour (#722), in EXPLORE from the first render:
    // nothing edits the house, and leaving the walk stays in EXPLORE.
    if (isTourSession()) store.getState().actions.setGameMode('live');
    return store;
  });
  const { setView, toggle } = viewStore.getState().actions;
  const view = useStore(viewStore, useShallow(viewExceptTime));
  // First-person walkthrough only runs in the 3D view; the 2D top-down renderer
  // has no PointerLockControls. This single signal gates walkthrough-aware
  // behaviour: canvas select/drag/hover, single-key shortcuts and the hook.
  const walkthroughActive = view.walkthroughMode && !view.view2D;
  // EXPLORE (the game mode) never edits the house, the 2D plan included: the
  // plan's clicks select only and the edit shortcuts are off (#699).
  const exploring = useStore(viewStore, (state) => state.gameMode === 'live');
  const designing = useStore(viewStore, (state) => state.gameMode === 'build');

  // The one call site per event: the sound, and on a touch device the buzz (#687).
  const playCue = useCallback(
    (cue: SoundCue) => {
      if (view.soundsEnabled) playSound(cue);
      if (view.hapticsEnabled) cueHaptic(cue);
    },
    [view.soundsEnabled, view.hapticsEnabled]
  );

  return { viewStore, setView, toggle, view, walkthroughActive, exploring, designing, playCue };
}
