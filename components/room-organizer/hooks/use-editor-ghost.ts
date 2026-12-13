'use client';

import { useEffect } from 'react';
import { notifyRefused } from '../lib/editor-notices';
import { storeyIsTraced } from '../lib/floor-plan-fit';
import { hasCollisions, type KeepOutRect } from '../lib/geometry';
import { gardenStandY, stackStandY } from '../lib/grounds';
import { t } from '../lib/i18n';
import { itemLabel } from '../lib/i18n/names';
import { fitRun, frontPathGate, runLot } from '../lib/item-run';
import { doorTrackRefusalIn, droppedShutters, hangsOnWallFace, openingOutsideSide, openingWallContext } from '../lib/opening-walls';
import { asDropped } from '../lib/person-seat';
import { surfaceUnder, withRest } from '../lib/stacking';
import { revealSetbacks } from '../three/reveals';
import { classifyOpeningOwners } from '../three/wall-openings';
import { usePlacementGhost, type UsePlacementGhostParams, type UsePlacementGhostResult } from './use-placement-ghost';
import type { SoundCue } from '../lib/sounds';
import type { CatalogItem, FloorLayout, FurnitureItem, GameMode, RoomLayout } from '../lib/types';

/** What the ghost needs from the scene and the views, passed through as is. */
type GhostScene = Pick<
  UsePlacementGhostParams,
  | 'ghost'
  | 'endGhost'
  | 'enabled'
  | 'sceneReady'
  | 'view2D'
  | 'canvasRef'
  | 'canvas2DRef'
  | 'worldPositionFromClient'
  | 'clientToWorld2D'
  | 'snapCatalogPlacement'
  | 'threeModuleRef'
  | 'sceneRef'
  | 'invalidate'
>;

export interface UseEditorGhostOptions extends GhostScene {
  layout: RoomLayout;
  activeFloor: FloorLayout;
  activeFloorIndex: number;
  activeFloorY: number;
  activeStoreyHeight: number;
  keepOut: readonly KeepOutRect[];
  /** One add, one cue (use-placement-flow); '' = nothing added. */
  placeDiscrete: (catalogItem: CatalogItem, position?: { x: number; z: number }, rotation?: number) => string;
  placeRunDiscrete: (items: FurnitureItem[]) => string;
  selectOnly: (id: string | null) => void;
  selectRun: (ids: readonly string[]) => void;
  playCue: (cue: SoundCue) => void;
  /** A mode switch (Design, Furnish, Explore) puts the ghost down. */
  gameMode: GameMode;
}

/**
 * The placement ghost (#463 d) with the editor's rules: its collision tint
 * (a barn door's track included, #1034), where it stands in a reveal (#758),
 * its outside side and shutters, runs and why one wasn't laid (#915), and
 * the ground it stands on in the garden.
 */
export function useEditorGhost({
  layout,
  activeFloor,
  activeFloorIndex,
  activeFloorY,
  activeStoreyHeight,
  keepOut,
  placeDiscrete,
  placeRunDiscrete,
  selectOnly,
  selectRun,
  playCue,
  gameMode,
  ...scene
}: UseEditorGhostOptions): UsePlacementGhostResult {
  const { ghost, endGhost } = scene;
  // Small decor held over a surface stands on it (#1115), as the reducer will place it.
  const stackRoom = { storeyHeight: activeStoreyHeight, building: { width: layout.width, height: layout.height, cutout: layout.cutout } };
  const surfaceFor = (item: FurnitureItem) => (item.position ? surfaceUnder(item, item.position, activeFloor.items, { room: stackRoom }) : null);
  const placementGhost = usePlacementGhost({
    ...scene,
    floorItems: activeFloor.items,
    collides: (item: FurnitureItem) =>
      hasCollisions(asDropped(withRest(item, surfaceFor(item), activeFloor.items), activeFloor.items), activeFloor.items, layout.width, layout.height, {
        keepOut,
        interiorWalls: activeFloor.interiorWalls,
        storeyHeight: activeStoreyHeight,
      }) ||
      // Red where a barn or pocket door would have no room for its track (#1034).
      doorTrackRefusalIn(item, layout, activeFloor) !== null,
    // Where it will stand: a door or window back in its reveal, curtains out in front of one (#758).
    revealSetback: (item: FurnitureItem) => {
      const items = [...activeFloor.items, item];
      const owners = classifyOpeningOwners(items, layout.width, layout.height, activeFloor.interiorWalls ?? [], layout.cutout);
      const context = {
        width: layout.width,
        depth: layout.height,
        cutout: layout.cutout,
        hiddenWalls: activeFloor.hiddenWalls,
        noWalls: storeyIsTraced(layout, activeFloorIndex),
      };
      return revealSetbacks(items, owners, context, activeStoreyHeight).get(item.id) ?? 0;
    },
    // A barn door's leaf and a window's shutters by the wall they will be in (#1034).
    outsideSide: (item: FurnitureItem) => (hangsOnWallFace(item) ? openingOutsideSide(item, layout) : undefined),
    shutters: (item: FurnitureItem) => droppedShutters(item, openingWallContext(layout, activeFloorIndex)),
    // placeDiscrete plays the place cue, or `refused` (hard budget, full floor).
    place: (catalogItem, position, rotation, keep) => {
      const id = placeDiscrete(catalogItem, position, rotation);
      // '' = refused, or declined at the soft budget's confirm.
      if (!id) return false;
      selectOnly(keep ? null : id);
      return true;
    },
    run: {
      lot: runLot(layout),
      gate: frontPathGate(layout),
      fit: (sections) =>
        fitRun(sections, { items: activeFloor.items, roomWidth: layout.width, roomDepth: layout.height, keepOut }),
      place: (_catalogItem, items, keep) => {
        const id = placeRunDiscrete(items);
        if (!id) return false;
        if (keep) selectOnly(null);
        else selectRun(items.map((item) => item.id));
        return true;
      },
      refuse: (blocker, roundLot) =>
        notifyRefused(
          roundLot && blocker.type === ghost?.type
            ? t('panelsB.runRoundLotTaken', { item: itemLabel(blocker) })
            : roundLot
            ? t('panelsB.runRoundLotBlocked', { item: itemLabel(blocker) })
            : t('panelsB.runBlocked', { item: itemLabel(blocker) }),
          playCue
        ),
    },
    floorY: activeFloorY,
    groundY: (item) => {
      const spot = surfaceFor(item);
      // On a surface: over the ground its parent stands on, as the drop will stand it (#1142).
      if (spot) return (stackStandY(withRest(item, spot, activeFloor.items), activeFloor.items, activeFloorIndex, layout) ?? activeFloorY) + spot.height;
      return item.position ? gardenStandY(item, activeFloorIndex, item.position, layout) : null;
    },
    storeyHeight: activeStoreyHeight,
  });
  // A mode switch (Design, Furnish, Explore) puts the ghost down too.
  useEffect(() => endGhost(), [gameMode, endGhost]);
  return placementGhost;
}
