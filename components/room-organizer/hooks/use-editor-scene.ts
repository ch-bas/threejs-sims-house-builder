'use client';

import { wallSideAt, type SelectedWall } from '../lib/wall-sides';
import { useServiceWorker } from './use-service-worker';
import { useThreeScene, type UseThreeSceneOptions, type UseThreeSceneResult } from './use-three-scene';
import { useVisitCount } from './use-visit-count';
import type { UseHistoryResult } from './use-history';
import type { FloorLayout } from '../lib/types';
import type { WalkerCards } from '../lib/walker-card';

type EditorHandled = 'selectOnly' | 'onItemTwistStart' | 'onItemTwist' | 'onItemTwistEnd' | 'onWalkerTap' | 'onWallSelect' | 'onFloorPointerMove';

export interface UseEditorSceneOptions extends Omit<UseThreeSceneOptions, EditorHandled> {
  /** EXPLORE never edits the house: an item press selects only (#722), a wall press opens nothing. */
  exploring: boolean;
  history: Pick<UseHistoryResult, 'holdGesture' | 'releaseGesture'>;
  /** A twist step; `first` is the gesture's first step. */
  rotateItemBy: (id: string, radians: number, first: boolean) => void;
  walkerCards: Pick<WalkerCards, 'select' | 'close'>;
  activeFloor: Pick<FloorLayout, 'interiorWalls'>;
  setSelectedWall: (wall: SelectedWall | null) => void;
  /** The floor pointer is tracked only while the wall tool consumes it. */
  drawWallMode: boolean;
  onFloorPointerMove: (x: number, z: number) => void;
}

/**
 * The 3D scene with the editor's handlers: a two-finger twist as one undo
 * entry (#689), a tap on a walker for its card (#906), a wall press that
 * picks the face pressed, and, once the first frame is up, the offline
 * worker (#933) and the anonymous visit count (#1037).
 */
export function useEditorScene({
  exploring,
  history,
  rotateItemBy,
  walkerCards,
  activeFloor,
  setSelectedWall,
  drawWallMode,
  onFloorPointerMove,
  ...scene
}: UseEditorSceneOptions): UseThreeSceneResult {
  const result = useThreeScene({
    ...scene,
    // EXPLORE never edits the house: an item press selects only (#722).
    selectOnly: exploring,
    // One gesture, one undo entry and one cue, however it pauses (#689).
    onItemTwistStart: history.holdGesture,
    onItemTwist: (id: string, radians: number, first: boolean) => rotateItemBy(id, radians, first),
    onItemTwistEnd: (_id: string, turned: boolean) => history.releaseGesture(turned),
    // A tap on a walker opens its card; on empty floor (null) closes it (#906).
    onWalkerTap: (walkerId: number | null, at: { x: number; y: number }) => (walkerId === null ? walkerCards.close() : walkerCards.select(walkerId, at)),
    onWallSelect: ({ wallId, kind, from }) => {
      // EXPLORE edits nothing, and this opens the paint target.
      if (exploring) return;
      const wall = kind === 'interior' ? activeFloor.interiorWalls?.find((entry) => entry.id === wallId) : undefined;
      setSelectedWall({ id: wallId, kind, ...(wall ? { side: wallSideAt(wall, from) } : {}) });
    },
    // Only track the floor pointer while wall-draw mode consumes it — the
    // handler writes React state per mousemove, re-rendering the whole tree,
    // and the hook skips the floor raycast when the handler is absent.
    ...(drawWallMode ? { onFloorPointerMove } : {}),
  });
  // Offline (#933): the service worker registers after the first frame.
  useServiceWorker(result.isReady && !result.shadersWarming);
  // The anonymous visit count (#1037), also after the first frame.
  useVisitCount(result.isReady && !result.shadersWarming);
  return result;
}
