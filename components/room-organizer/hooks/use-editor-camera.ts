'use client';

import { useCallback, useMemo } from 'react';
import { storeyIsTraced } from '../lib/floor-plan-fit';
import { isInsideBuilding } from '../lib/footprint';
import { ROOF_EAVE_OVERHANG, roofAsBuilt, roofPeakHeight } from '../lib/roof-shape';
import { focusCoverFor } from '../lib/scene-insets';
import { buildingHeight } from '../lib/storeys';
import { sceneWallDisplay } from '../lib/walkthrough-view';
import { useCameraPresets, type FocusView, type UseCameraPresetsOptions } from './use-camera-presets';
import type { CameraPreset, FloorLayout, FurnitureItem, RoomLayout, ViewSettings } from '../lib/types';

export interface UseEditorCameraOptions extends Required<Pick<UseCameraPresetsOptions, 'cameraRef' | 'controlsRef' | 'canvasRef' | 'addFrameJob'>> {
  layout: RoomLayout;
  activeFloor: Pick<FloorLayout, 'interiorWalls' | 'hiddenWalls'>;
  activeFloorIndex: number;
  activeFloorY: number;
  activeStoreyHeight: number;
  view: Pick<ViewSettings, 'wallDisplay' | 'showAllFloors' | 'view2D'>;
  walkthroughActive: boolean;
  /** The scene is up: the orbit camera is live once the 3D view shows too. */
  isReady: boolean;
  invalidate: () => void;
  /** The ground height under a point outside the house, as the orbit sees it. */
  groundAt: (z: number) => number;
}

export interface EditorCamera {
  applyPreset(preset: CameraPreset): void;
  focusOn(target: { x: number; z: number }, view?: FocusView): void;
  fitToRoom(): void;
  /** F: frame an item, under the roof or the storey above if they hide it (#783). */
  focusOnItem(item: FurnitureItem | null): void;
}

/**
 * The orbit camera as the editor frames it: the presets, Fit and Focus,
 * with the roof kept in view while it shows and Focus looking past what
 * covers the item.
 */
export function useEditorCamera({
  layout,
  activeFloor,
  activeFloorIndex,
  activeFloorY,
  activeStoreyHeight,
  view,
  walkthroughActive,
  isReady,
  invalidate,
  groundAt,
  cameraRef,
  controlsRef,
  canvasRef,
  addFrameJob,
}: UseEditorCameraOptions): EditorCamera {
  // The roof as camera framing sees it: on screen only with the walls up,
  // on the top storey or with every storey shown (as the roof effect shows it;
  // the walkthrough shows every storey, #446).
  const roofStyle = layout.roof?.style ?? 'none';
  const roofShows =
    roofStyle !== 'none' &&
    sceneWallDisplay(view.wallDisplay, walkthroughActive) === 'up' &&
    (view.showAllFloors || walkthroughActive || activeFloorIndex === layout.floors.length - 1);
  // Open to the sky, walls fully up can still hide a focused item (#783).
  const sceneWalls = sceneWallDisplay(view.wallDisplay, walkthroughActive);
  // A traced storey builds no shell walls; an underlay keeps them (#920, per storey #936).
  const tracedGround = storeyIsTraced(layout, activeFloorIndex);
  const roofPeak = roofShows && layout.roof ? roofPeakHeight(roofAsBuilt(layout.roof, layout), layout.width, layout.height, layout.cutout) : 0;
  const framedRoof = useMemo(
    () => (roofShows ? { peak: roofPeak, overhang: ROOF_EAVE_OVERHANG } : null),
    [roofShows, roofPeak]
  );
  const { applyPreset, focusOn, fitToRoom } = useCameraPresets({
    cameraRef,
    controlsRef,
    invalidate,
    roomSize: Math.max(layout.width, layout.height),
    roomWidth: layout.width,
    roomDepth: layout.height,
    buildingHeight: buildingHeight(layout.floors),
    roof: framedRoof,
    canvasRef,
    active: isReady && !view.view2D,
    walkthroughActive,
    addFrameJob,
  });

  const floorCount = layout.floors.length;
  const { width, height, cutout } = layout;
  const { interiorWalls, hiddenWalls } = activeFloor;
  const { showAllFloors } = view;
  const focusOnItem = useCallback(
    (item: FurnitureItem | null) => {
      if (!item?.position) return;
      const { x, z } = item.position;
      const building = { width, height, cutout };
      // A flat roof counts: only 'none' leaves the storey open to the sky.
      const covered = roofShows || (showAllFloors && activeFloorIndex < floorCount - 1);
      focusOn(item.position, {
        floorY: isInsideBuilding(building, x, z) || activeFloorIndex > 0 ? activeFloorY : groundAt(z),
        size: Math.max(item.width, item.depth, item.height),
        cover: focusCoverFor({
          covered,
          wallDisplay: sceneWalls,
          storeyHeight: activeStoreyHeight,
          building,
          walls: interiorWalls ?? [],
          hiddenSides: hiddenWalls ?? [],
          noShell: tracedGround,
        }),
      });
    },
    [
      interiorWalls,
      hiddenWalls,
      activeFloorIndex,
      activeFloorY,
      floorCount,
      width,
      height,
      cutout,
      focusOn,
      roofShows,
      sceneWalls,
      tracedGround,
      showAllFloors,
      activeStoreyHeight,
      groundAt,
    ]
  );

  return { applyPreset, focusOn, fitToRoom, focusOnItem };
}
