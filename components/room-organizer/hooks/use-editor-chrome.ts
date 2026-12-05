'use client';

import { useMemo } from 'react';
import { catalogItemFromDrag } from '../lib/catalog-variants';
import { FURNITURE_CATALOG } from '../lib/constants';
import type { RoomEditorContextValue } from '../contexts';
import type { UseWalkthroughResult } from './use-walkthrough';
import type { CatalogItem, FloorLayout } from '../lib/types';

type Vec2 = { x: number; z: number };

export interface CatalogDropOptions {
  exploring: boolean;
  view2D: boolean;
  clientToWorld2D: (clientX: number, clientY: number) => Vec2 | null;
  worldPositionFromClient: (clientX: number, clientY: number) => Vec2 | null;
  /** One add, one cue; '' = nothing added. */
  placeDiscrete: (catalogItem: CatalogItem, position?: Vec2) => string;
  selectOnly: (id: string | null) => void;
}

/**
 * A catalogue tile dropped on the scene: placed where it fell and selected,
 * never in EXPLORE. The 2D plan inverts the renderer's view transform; 3D
 * raycasts (#166).
 */
export function dropCatalogItem(clientX: number, clientY: number, key: string, options: CatalogDropOptions): void {
  const { exploring, view2D, clientToWorld2D, worldPositionFromClient, placeDiscrete, selectOnly } = options;
  if (exploring) return;
  const item = catalogItemFromDrag(FURNITURE_CATALOG, key);
  if (!item) return;
  const world = view2D ? clientToWorld2D(clientX, clientY) : worldPositionFromClient(clientX, clientY);
  const newId = placeDiscrete(item, world ?? undefined);
  if (!newId) return;
  selectOnly(newId);
}

export interface WalkHudSource {
  walk: Pick<UseWalkthroughResult, 'locked' | 'lockRefused' | 'seatName' | 'lamp' | 'seated' | 'setStick' | 'toggleSit'>;
  floorName: string;
  floorCount: number;
  activeFloorIndex: number;
  onExit: () => void;
  onChangeFloor: (delta: number) => void;
  onAdvanceTime: (deltaHours: number) => void;
}

/** The walkthrough HUD's props (panels/walk-hud, checked where they are passed) while walking, else null. */
export function walkHudFor(walking: boolean, { walk, floorName, floorCount, activeFloorIndex, onExit, onChangeFloor, onAdvanceTime }: WalkHudSource) {
  if (!walking) return null;
  return {
    locked: walk.locked,
    lockRefused: walk.lockRefused,
    seatName: walk.seatName,
    lamp: walk.lamp,
    seated: walk.seated,
    floorName,
    multiFloor: floorCount > 1,
    canFloorUp: activeFloorIndex < floorCount - 1,
    canFloorDown: activeFloorIndex > 0,
    onStick: walk.setStick,
    onToggleSit: walk.toggleSit,
    onExit,
    onChangeFloor,
    onAdvanceTime,
  };
}

/** The item under the pointer on the active storey, for the hover card; null when it is gone. */
export function hoveredItem(
  hover: { id: string; clientX: number; clientY: number } | null,
  floor: Pick<FloorLayout, 'items'>
): { item: FloorLayout['items'][number]; clientX: number; clientY: number } | null {
  if (!hover) return null;
  const item = floor.items.find((entry) => entry.id === hover.id);
  return item ? { item, clientX: hover.clientX, clientY: hover.clientY } : null;
}

/** The editor context's value, memoised on its fields, so consumers re-render only on a real change. */
export function useRoomEditorValue({
  layout,
  activeFloor,
  activeFloorIndex,
  actions,
  collidingIds,
  recentColors,
  pushColor,
  playCue,
  history,
  isReady,
  error,
}: RoomEditorContextValue): RoomEditorContextValue {
  return useMemo<RoomEditorContextValue>(
    () => ({
      layout,
      activeFloor,
      activeFloorIndex,
      actions,
      collidingIds,
      recentColors,
      pushColor,
      playCue,
      history,
      isReady,
      error,
    }),
    [
      layout, activeFloor, activeFloorIndex, actions,
      collidingIds,
      recentColors, pushColor, playCue,
      history, isReady, error,
    ]
  );
}
