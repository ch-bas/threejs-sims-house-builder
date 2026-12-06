'use client';

import { useMemo } from 'react';
import { useEditorView } from './contexts/editor-view-context';
import { catalogHighlightKey, highlightIdsFromKey } from './hooks/editor-view-store';
import { useCameraTargetOnStorey } from './hooks/use-camera-presets';
import { useSceneEffects, type UseSceneEffectsParams } from './hooks/use-scene-effects';
import { floorElevation, storeyHeight } from './lib/storeys';

export type SceneEffectsProps = Omit<UseSceneEffectsParams, 'view' | 'highlightedIds' | 'lampsOff' | 'tvsOn' | 'walkingPetId'>;

// Renders nothing: it owns the scene effects, subscribed to the whole view
// (time of day included) and to the catalog search's highlighted items.
// Called from a child of the editor so that a time-of-day tick or a search
// keystroke re-renders this alone (#148).
export function SceneEffects(props: SceneEffectsProps): null {
  const view = useEditorView((state) => state.view);
  // A string key, so a keystroke that matches the same items keeps the set's
  // identity and leaves the furniture effect alone.
  const highlightKey = useEditorView((state) => catalogHighlightKey(state.catalogQuery, props.activeFloor.items));
  const highlightedIds = useMemo(() => highlightIdsFromKey(highlightKey), [highlightKey]);
  // Lamps switched off in EXPLORE (#910).
  const lampsOff = useEditorView((state) => state.lampsOff);
  // TVs switched on in EXPLORE (#910).
  const tvsOn = useEditorView((state) => state.tvsOn);
  // The pet walking in EXPLORE (#1123): its contact patch goes with it.
  const walkingPetId = useEditorView((state) => state.walkingPetId);
  // Ahead of the scene effects (#393); a floor switch glides (#930).
  const { layout, activeFloor, activeFloorIndex, cameraRef, controlsRef, invalidate } = props;
  useCameraTargetOnStorey({
    cameraRef,
    controlsRef,
    targetY: floorElevation(layout.floors, activeFloorIndex) + storeyHeight(activeFloor) / 2,
    floorIndex: activeFloorIndex,
    walkthroughActive: view.walkthroughMode && !view.view2D,
    invalidate,
  });
  useSceneEffects({ ...props, view, highlightedIds, lampsOff, tvsOn, walkingPetId });
  return null;
}
