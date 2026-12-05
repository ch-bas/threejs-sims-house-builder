'use client';

import { useRef, type MutableRefObject } from 'react';
import { interiorWallHeight } from '../lib/storeys';
import { clearWallGhosts, renderWallGhosts } from '../three/interior-walls';
import { useWallEdit, type UseWallEditParams, type UseWallEditResult, type WallMovePreview } from './use-wall-edit';
import type { LayoutActions } from './use-layout-state';
import type { SoundCue } from '../lib/sounds';
import type { FloorLayout } from '../lib/types';
import type { SelectedWall } from '../lib/wall-sides';
import type * as ThreeNS from 'three';

export interface UseWallMoveOptions extends Pick<UseWallEditParams, 'enabled' | 'pressDrags' | 'layout' | 'activeFloor' | 'activeFloorIndex' | 'onRefused'> {
  selectedWall: SelectedWall | null;
  actions: Pick<LayoutActions, 'updateInteriorWalls'>;
  /** History's commit, so each move is its own undo step. */
  commitStepRef: MutableRefObject<() => void>;
  playCue: (cue: SoundCue) => void;
}

export interface WallMove extends UseWallEditResult {
  /** The selected partition, when it is one: the wall the gesture moves. */
  interiorSelectedWallId: string | null;
  /** Set once the scene exists: draws the moved walls' 3D ghosts (`paintWallGhosts`). */
  ghostsRef: MutableRefObject<((preview: WallMovePreview | null) => void) | null>;
}

/** Moving a selected wall, in both views (#718): one undo step and one cue per move. */
export function useWallMove({ selectedWall, actions, commitStepRef, playCue, ...edit }: UseWallMoveOptions): WallMove {
  const interiorSelectedWallId = selectedWall?.kind === 'interior' ? selectedWall.id : null;
  const ghostsRef = useRef<((preview: WallMovePreview | null) => void) | null>(null);
  const wallEdit = useWallEdit({
    ...edit,
    selectedWallId: interiorSelectedWallId,
    ghostsRef,
    onMove: (patches) => {
      // One undo step, however quickly the next move follows.
      commitStepRef.current();
      actions.updateInteriorWalls(patches);
      playCue('place');
    },
  });
  return { ...wallEdit, interiorSelectedWallId, ghostsRef };
}

export interface WallGhostScene {
  threeModuleRef: MutableRefObject<typeof import('../three/three-runtime') | null>;
  sceneRef: MutableRefObject<ThreeNS.Scene | null>;
  invalidate: () => void;
  floorY: number;
  floor: FloorLayout;
}

/** The 3D ghosts of a wall move in progress, red when refused; cleared with null. */
export function paintWallGhosts(preview: WallMovePreview | null, { threeModuleRef, sceneRef, invalidate, floorY, floor }: WallGhostScene): void {
  const THREE = threeModuleRef.current;
  const scene = sceneRef.current;
  if (!THREE || !scene) return;
  if (preview) renderWallGhosts(THREE, scene, preview.moved, floorY, interiorWallHeight(floor), preview.refusal !== null);
  else clearWallGhosts(scene);
  invalidate();
}
